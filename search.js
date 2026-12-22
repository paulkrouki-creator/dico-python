/* =========================================================
   VARIABLES
   ========================================================= */

let matches = [];
let currentIndex = -1;

const searchInput =
    document.getElementById('searchInput');

const searchBtn =
    document.getElementById('searchBtn');

const searchInfo =
    document.getElementById('searchInfo');

const content =
    document.getElementById('content');

const scrollIndicator =
    document.getElementById('scrollIndicator');

let originalContent = '';

let isValidated = false;

let fullscreenColumnClass = null;

/*
 * Timer utilisé pour éviter de lancer une recherche
 * complète à chaque caractère tapé.
 */
let previewTimer = null;


/* =========================================================
   ATTENDRE LE CHARGEMENT DES FICHIERS
   ========================================================= */

document.addEventListener('filesLoaded', () => {

    originalContent =
        content.innerHTML;

    console.log(
        'Contenu original enregistré.'
    );

});


/* =========================================================
   OUTILS
   ========================================================= */

function escapeRegExp(string) {

    return string.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
    );

}


/*
 * Normalisation utilisée pour la comparaison.
 *
 * NFC conserve les accents.
 *
 * Exemple :
 *
 * "Bonjour" → "bonjour"
 * "BÔNJOUR" → "bônjour"
 *
 * "o" ≠ "ô"
 */
function normalizeForDistance(string) {

    return string
        .normalize('NFC')
        .toLowerCase();

}


/* =========================================================
   ERREURS AUTORISÉES
   ========================================================= */

function getAllowedDistance(length) {

    if (length <= 3) {
        return 0;
    }

    if (length <= 6) {
        return 1;
    }

    return 2;

}


/* =========================================================
   SYMBOLES
   ========================================================= */

function isSymbolCharacter(char) {

    if (!char) {
        return false;
    }

    return !/[\p{L}\p{N}\s]/u.test(char);

}


/*
 * Retourne une chaîne contenant uniquement
 * les symboles du texte.
 *
 * Exemple :
 *
 * "age < 1"  → "<"
 * "a >= 10"  → ">="
 */
function getSymbolSignature(text) {

    let result = '';

    for (const char of text) {

        if (isSymbolCharacter(char)) {
            result += char;
        }

    }

    return result;

}


/*
 * Comparaison rapide des symboles.
 *
 * IMPORTANT :
 * Les symboles doivent être strictement identiques
 * et dans le même ordre.
 */
function symbolsAreCompatible(
    candidate,
    searchSymbolSignature
) {

    let symbolIndex = 0;

    for (const char of candidate) {

        if (!isSymbolCharacter(char)) {
            continue;
        }

        if (
            symbolIndex >=
            searchSymbolSignature.length
        ) {
            return false;
        }

        if (
            char !==
            searchSymbolSignature[symbolIndex]
        ) {
            return false;
        }

        symbolIndex++;

    }

    return (
        symbolIndex ===
        searchSymbolSignature.length
    );

}


/* =========================================================
   LEVENSHTEIN OPTIMISÉ
   AVEC INTERDICTION DE 2 GAPS CONSÉCUTIFS
   ========================================================= */

/*
 * Même règle que ton ancienne fonction :
 *
 * - substitution autorisée
 * - insertion autorisée
 * - suppression autorisée
 * - MAIS pas 2 insertions/suppressions consécutives
 *
 * La différence importante :
 *
 * - pas de tableau 3D ;
 * - seulement quelques tableaux ;
 * - abandon immédiat si la distance minimale
 *   de la ligne dépasse la limite.
 *
 * maxDistance vaut généralement 0, 1 ou 2.
 */
function levenshteinDistanceNoConsecutiveGaps(
    a,
    b,
    maxDistance
) {

    /*
     * Égalité immédiate.
     */
    if (a === b) {
        return 0;
    }


    /*
     * Différence de longueur trop importante.
     */
    if (
        Math.abs(
            a.length - b.length
        ) > maxDistance
    ) {
        return maxDistance + 1;
    }


    /*
     * Cas vides.
     */
    if (a.length === 0) {
        return b.length;
    }

    if (b.length === 0) {
        return a.length;
    }


    /*
     * Pour économiser la mémoire,
     * on garde la chaîne la plus courte
     * dans les colonnes.
     */
    if (a.length > b.length) {
        [a, b] = [b, a];
    }


    const width =
        a.length + 1;


    /*
     * Deux états :
     *
     * 0 = dernière opération normale
     * 1 = dernière opération = gap
     *
     * On utilise seulement deux lignes.
     */
    let previousNormal =
        new Float32Array(width);

    let previousGap =
        new Float32Array(width);

    let currentNormal =
        new Float32Array(width);

    let currentGap =
        new Float32Array(width);


    /*
     * Initialisation.
     *
     * Float32Array initialise à 0,
     * donc on doit remplir avec Infinity.
     */
    previousNormal.fill(Infinity);
    previousGap.fill(Infinity);

    currentNormal.fill(Infinity);
    currentGap.fill(Infinity);


    previousNormal[0] = 0;


    /*
     * Première ligne :
     *
     * a vide → b
     *
     * Une seule insertion est autorisée.
     */
    if (b.length >= 1) {

        /*
         * On n'a besoin que de la première colonne
         * utile au calcul.
         */
    }


    for (
        let j = 1;
        j <= b.length;
        j++
    ) {

        currentNormal.fill(Infinity);
        currentGap.fill(Infinity);

        /*
         * Cas :
         *
         * a = ""
         * b = un caractère
         *
         * Une seule insertion est autorisée.
         */
        if (j === 1) {
            currentGap[0] = 1;
        }


        /*
         * Pour j > 1, deux insertions consécutives
         * seraient nécessaires → interdit.
         */


        let rowMin = Infinity;


        for (
            let i = 1;
            i <= a.length;
            i++
        ) {

            /*
             * -------------------------------------------------
             * 1. SUBSTITUTION / IDENTIQUE
             * -------------------------------------------------
             */

            const substitutionCost =
                a[i - 1] === b[j - 1]
                    ? 0
                    : 1;


            currentNormal[i] =
                Math.min(
                    previousNormal[i - 1],
                    previousGap[i - 1]
                ) +
                substitutionCost;


            /*
             * -------------------------------------------------
             * 2. SUPPRESSION
             * -------------------------------------------------
             *
             * Autorisée uniquement si l'opération
             * précédente n'était pas un gap.
             */

            currentGap[i] =
                previousNormal[i] + 1;


            /*
             * -------------------------------------------------
             * 3. INSERTION
             * -------------------------------------------------
             *
             * Même règle :
             * on ne peut venir que d'un état normal.
             */

            currentGap[i] =
                Math.min(
                    currentGap[i],
                    currentNormal[i - 1] + 1
                );


            /*
             * Meilleure distance actuelle.
             */
            const value =
                Math.min(
                    currentNormal[i],
                    currentGap[i]
                );


            if (value < rowMin) {
                rowMin = value;
            }

        }


        /*
         * Si toute la ligne dépasse déjà
         * la distance autorisée, impossible
         * d'obtenir un résultat valide.
         */
        if (
            rowMin >
            maxDistance
        ) {

            return maxDistance + 1;

        }


        /*
         * Échanger les lignes.
         */
        [
            previousNormal,
            currentNormal
        ] = [
            currentNormal,
            previousNormal
        ];


        [
            previousGap,
            currentGap
        ] = [
            currentGap,
            previousGap
        ];

    }


    return Math.min(
        previousNormal[a.length],
        previousGap[a.length]
    );

}


/* =========================================================
   OBTENIR LES NŒUDS TEXTE
   ========================================================= */

function getTextNodes(node) {

    const walker =
        document.createTreeWalker(
            node,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode(textNode) {

                    const parent =
                        textNode.parentElement;


                    if (!parent) {
                        return NodeFilter.FILTER_REJECT;
                    }


                    if (
                        parent.closest(
                            'script, style'
                        )
                    ) {

                        return NodeFilter.FILTER_REJECT;

                    }


                    if (
                        parent.closest(
                            '.search-match'
                        )
                    ) {

                        return NodeFilter.FILTER_REJECT;

                    }


                    return NodeFilter.FILTER_ACCEPT;

                }
            }
        );


    const textNodes = [];

    let currentNode;


    while (
        (currentNode =
            walker.nextNode())
    ) {

        textNodes.push(
            currentNode
        );

    }


    return textNodes;

}


/* =========================================================
   CONSTRUIRE LA CARTE DU TEXTE
   ========================================================= */

function buildTextMap(textNodes) {

    let fullText = '';

    const positions = [];


    for (
        const node of textNodes
    ) {

        const start =
            fullText.length;


        fullText +=
            node.nodeValue;


        const end =
            fullText.length;


        positions.push({
            node,
            start,
            end
        });

    }


    return {
        fullText,
        positions
    };

}


/* =========================================================
   TRANSFORMER POSITION GLOBALE → DOM
   ========================================================= */

function findPosition(
    positions,
    position,
    isEnd = false
) {

    /*
     * La recherche binaire évite de parcourir
     * tous les nœuds texte à chaque résultat.
     *
     * C'est particulièrement utile si le document
     * contient beaucoup de petits nœuds.
     */

    let low = 0;
    let high =
        positions.length - 1;


    while (low <= high) {

        const mid =
            (low + high) >> 1;

        const info =
            positions[mid];


        if (
            position < info.start
        ) {

            high =
                mid - 1;

            continue;

        }


        if (
            position > info.end
        ) {

            low =
                mid + 1;

            continue;

        }


        /*
         * Début exactement à la fin d'un nœud :
         * on préfère le nœud suivant.
         */
        if (
            !isEnd &&
            position === info.end &&
            mid < positions.length - 1
        ) {

            low =
                mid + 1;

            continue;

        }


        return {
            node: info.node,
            offset:
                position -
                info.start
        };

    }


    /*
     * Fin exacte du dernier nœud.
     */
    if (
        positions.length > 0 &&
        position ===
            positions[
                positions.length - 1
            ].end
    ) {

        const last =
            positions[
                positions.length - 1
            ];


        return {
            node: last.node,
            offset:
                last.node.nodeValue.length
        };

    }


    return null;

}


/* =========================================================
   CRÉER UN MARK
   ========================================================= */

function insertHighlight(
    positions,
    start,
    end,
    previewMode
) {

    const startInfo =
        findPosition(
            positions,
            start
        );


    const endInfo =
        findPosition(
            positions,
            end,
            true
        );


    if (
        !startInfo ||
        !endInfo
    ) {

        return false;

    }


    const range =
        document.createRange();


    range.setStart(
        startInfo.node,
        startInfo.offset
    );


    range.setEnd(
        endInfo.node,
        endInfo.offset
    );


    const fragment =
        range.extractContents();


    const mark =
        document.createElement(
            'mark'
        );


    mark.className =
        previewMode
            ? 'search-match preview'
            : 'search-match';


    mark.appendChild(
        fragment
    );


    range.insertNode(
        mark
    );


    return true;

}


/* =========================================================
   RECHERCHE EXACTE RAPIDE
   ========================================================= */

function highlightExactText(
    node,
    regex,
    previewMode
) {

    const textNodes =
        getTextNodes(node);


    const {
        fullText,
        positions
    } =
        buildTextMap(
            textNodes
        );


    /*
     * On récupère le terme directement
     * depuis le champ de recherche.
     */
    const searchTerm =
        searchInput.value.trim();


    const search =
        normalizeForDistance(
            searchTerm
        );


    if (!search) {
        return false;
    }


    const results = [];


    /*
     * Recherche native beaucoup plus rapide
     * que substring() à chaque position.
     */
    let start = 0;


    while (
        (start =
            fullText
                .toLocaleLowerCase()
                .indexOf(
                    search,
                    start
                )
        ) !== -1
    ) {

        /*
         * Vérification du début de mot.
         */
        const previousChar =
            start > 0
                ? fullText[start - 1]
                : '';


        const searchIsWord =
            /^[\p{L}\p{N}_]+$/u.test(
                search
            );


        if (
            !searchIsWord ||
            !/[\p{L}\p{N}_]/u.test(
                previousChar
            )
        ) {

            results.push({
                start,
                end:
                    start +
                    search.length
            });

        }


        start +=
            Math.max(
                search.length,
                1
            );

    }


    /*
     * Aucun résultat.
     */
    if (
        results.length === 0
    ) {

        return false;

    }


    /*
     * Surlignage de droite à gauche.
     */
    for (
        let i =
            results.length - 1;

        i >= 0;

        i--
    ) {

        insertHighlight(
            positions,
            results[i].start,
            results[i].end,
            previewMode
        );

    }


    return true;

}


/* =========================================================
   RECHERCHE APPROXIMATIVE OPTIMISÉE
   ========================================================= */

function highlightFuzzyText(
    node,
    searchTerm,
    previewMode
) {

    const textNodes =
        getTextNodes(node);


    const {
        fullText,
        positions
    } =
        buildTextMap(
            textNodes
        );


    /*
     * Normalisation UNE SEULE FOIS.
     */
    const text =
        normalizeForDistance(
            fullText
        );


    const search =
        normalizeForDistance(
            searchTerm
        );


    if (!search) {
        return false;
    }


    /*
     * Informations calculées une seule fois.
     */
    const searchLength =
        search.length;


    const searchAllowed =
        getAllowedDistance(
            searchLength
        );


    const searchIsWord =
        /^[\p{L}\p{N}_]+$/u.test(
            search
        );


    const searchSymbols =
        getSymbolSignature(
            search
        );


    const minLength =
        Math.max(
            1,
            searchLength -
            searchAllowed
        );


    const maxLength =
        searchLength +
        searchAllowed;


    const results = [];


    /* =====================================================
       1. RECHERCHE EXACTE RAPIDE
       ===================================================== */

    /*
     * Pour les recherches exactes, indexOf()
     * est énormément plus rapide qu'une boucle
     * caractère par caractère.
     */
    let exactIndex = 0;


    while (
        (
            exactIndex =
                text.indexOf(
                    search,
                    exactIndex
                )
        ) !== -1
    ) {

        const previousChar =
            exactIndex > 0
                ? text[exactIndex - 1]
                : '';


        /*
         * Même règle que ton code :
         *
         * pas de début au milieu d'un mot.
         */
        if (
            !searchIsWord ||
            !/[\p{L}\p{N}_]/u.test(
                previousChar
            )
        ) {

            results.push({
                start: exactIndex,
                end:
                    exactIndex +
                    searchLength,
                distance: 0
            });

        }


        exactIndex +=
            Math.max(
                1,
                searchLength
            );

    }


    /*
     * Si on trouve de l'exact :
     * aucune recherche fuzzy supplémentaire.
     */
    if (
        results.length > 0
    ) {

        for (
            let i =
                results.length - 1;

            i >= 0;

            i--
        ) {

            insertHighlight(
                positions,
                results[i].start,
                results[i].end,
                previewMode
            );

        }


        return true;

    }


    /* =====================================================
       2. RECHERCHE APPROXIMATIVE
       ===================================================== */

    /*
     * On parcourt le texte normalisé.
     *
     * IMPORTANT :
     * on utilise "text" et non fullText,
     * car text a déjà été normalisé.
     */

    let start = 0;


    while (
        start < text.length
    ) {

        /*
         * Une recherche mot ne doit pas
         * démarrer au milieu d'un mot.
         */
        if (
            searchIsWord &&
            start > 0 &&
            /[\p{L}\p{N}_]/u.test(
                text[start - 1]
            )
        ) {

            start++;
            continue;

        }


        let bestMatch = null;


        /*
         * On essaie les différentes longueurs
         * possibles.
         */
        for (
            let length =
                minLength;

            length <= maxLength;

            length++
        ) {

            const end =
                start +
                length;


            if (
                end > text.length
            ) {

                continue;

            }


            /*
             * Filtre très rapide :
             *
             * différence de longueur.
             */
            if (
                Math.abs(
                    searchLength -
                    length
                ) >
                searchAllowed
            ) {

                continue;

            }


            /*
             * -------------------------------------------------
             * Vérification des symboles
             * -------------------------------------------------
             *
             * On évite de créer substring()
             * avant d'avoir besoin du candidat.
             */

            let symbolIndex = 0;
            let symbolsValid = true;


            for (
                let i = start;
                i < end;
                i++
            ) {

                const char =
                    text[i];


                if (
                    !isSymbolCharacter(
                        char
                    )
                ) {

                    continue;

                }


                if (
                    symbolIndex >=
                    searchSymbols.length
                ) {

                    symbolsValid = false;
                    break;

                }


                if (
                    char !==
                    searchSymbols[
                        symbolIndex
                    ]
                ) {

                    symbolsValid = false;
                    break;

                }


                symbolIndex++;

            }


            if (
                !symbolsValid ||
                symbolIndex !==
                    searchSymbols.length
            ) {

                continue;

            }


            /*
             * -------------------------------------------------
             * Frontière de mot
             * -------------------------------------------------
             */
            const nextChar =
                end < text.length
                    ? text[end]
                    : '';


            if (
                searchIsWord &&
                /[\p{L}\p{N}_]/u.test(
                    nextChar
                )
            ) {

                continue;

            }


            /*
             * -------------------------------------------------
             * Distance
             * -------------------------------------------------
             */

            const candidate =
                text.slice(
                    start,
                    end
                );


            const distance =
                levenshteinDistanceNoConsecutiveGaps(
                    search,
                    candidate,
                    searchAllowed
                );


            if (
                distance >
                searchAllowed
            ) {

                continue;

            }


            /*
             * On garde le meilleur résultat
             * pour cette position.
             */
            bestMatch = {
                start,
                end,
                distance,
                length
            };


            /*
             * Distance 0 = impossible de faire mieux.
             */
            if (
                distance === 0
            ) {

                break;

            }

        }


        if (bestMatch) {

            results.push(
                bestMatch
            );


            /*
             * On saute directement le résultat.
             *
             * Cela évite de rechercher à l'intérieur
             * d'une occurrence déjà trouvée.
             */
            start =
                bestMatch.end;

        }
        else {

            start++;

        }

    }


    /* =====================================================
       3. AUCUN RÉSULTAT
       ===================================================== */

    if (
        results.length === 0
    ) {

        return false;

    }


    /* =====================================================
       4. SÉCURITÉ CONTRE LES CHEVAUCHEMENTS
       ===================================================== */

    results.sort(
        (a, b) => {

            if (
                a.start !== b.start
            ) {

                return (
                    a.start -
                    b.start
                );

            }


            if (
                a.distance !==
                b.distance
            ) {

                return (
                    a.distance -
                    b.distance
                );

            }


            return (
                b.end -
                b.start
            ) -
            (
                a.end -
                a.start
            );

        }
    );


    const filteredResults = [];

    let lastEnd = -1;


    for (
        const result of results
    ) {

        if (
            result.start <
            lastEnd
        ) {

            continue;

        }


        filteredResults.push(
            result
        );


        lastEnd =
            result.end;

    }


    /* =====================================================
       5. SURLIGNAGE
       ===================================================== */

    for (
        let i =
            filteredResults.length - 1;

        i >= 0;

        i--
    ) {

        const result =
            filteredResults[i];


        insertHighlight(
            positions,
            result.start,
            result.end,
            previewMode
        );

    }


    return true;

}


/* =========================================================
   REGEXP EXACTE
   ========================================================= */

function createSearchRegex(
    searchTerm
) {

    const escapedTerm =
        escapeRegExp(
            searchTerm
        );


    const wholeWordCheckbox =
        document.getElementById(
            'whole-word-only'
        );


    const wholeWord =
        wholeWordCheckbox
            ? wholeWordCheckbox.checked
            : false;


    if (!wholeWord) {

        return new RegExp(
            escapedTerm,
            'giu'
        );

    }


    return new RegExp(
        `(?<![\\p{L}\\p{N}_])${escapedTerm}(?![\\p{L}\\p{N}_])`,
        'giu'
    );

}


/* =========================================================
   HIGHLIGHT PRINCIPAL
   ========================================================= */

function highlightText(
    node,
    regex,
    previewMode
) {

    const accentCheckbox =
        document.getElementById(
            'respect-accents'
        );


    const respectAccents =
        accentCheckbox
            ? accentCheckbox.checked
            : false;


    const searchTerm =
        searchInput.value.trim();


    /*
     * Accents respectés :
     * recherche exacte.
     */
    if (respectAccents) {

        return highlightExactText(
            node,
            regex,
            previewMode
        );

    }


    /*
     * Accents non respectés :
     * recherche approximative.
     */
    return highlightFuzzyText(
        node,
        searchTerm,
        previewMode
    );

}


/* =========================================================
   CONSTRUIRE LES HIGHLIGHTS
   ========================================================= */

function buildHighlights(
    searchTerm,
    previewMode = false
) {

    if (!searchTerm) {
        return;
    }


    /*
     * Toujours repartir du contenu original.
     */
    const tempContainer =
        document.createElement(
            'div'
        );


    tempContainer.innerHTML =
        originalContent;


    /*
     * RegExp du mode exact.
     */
    const regex =
        createSearchRegex(
            searchTerm
        );


    highlightText(
        tempContainer,
        regex,
        previewMode
    );


    /*
     * Réinjecter dans le DOM.
     */
    content.innerHTML =
        tempContainer.innerHTML;


    /*
     * Restaurer le plein écran.
     */
    if (fullscreenColumnClass) {

        const column =
            content.querySelector(
                `.column.${fullscreenColumnClass}`
            );


        if (column) {

            column.classList.add(
                'fullscreen'
            );

        }

    }


    /*
     * Récupérer les résultats.
     */
    matches =
        Array.from(
            content.querySelectorAll(
                'mark.search-match'
            )
        );

}


/* =========================================================
   APERÇU
   ========================================================= */

function previewSearch() {

    const searchTerm =
        searchInput.value.trim();


    matches = [];

    currentIndex = -1;

    isValidated = false;


    if (!searchTerm) {

        restoreOriginalContent();

        searchInfo.textContent = '';

        scrollIndicator.classList.remove(
            'visible'
        );

        return;

    }


    buildHighlights(
        searchTerm,
        true
    );


    if (
        matches.length === 0
    ) {

        searchInfo.textContent =
            'Aucun résultat';


        scrollIndicator.classList.remove(
            'visible'
        );


        return;

    }


    searchInfo.textContent =
        `${matches.length} résultat(s)`;

}


/* =========================================================
   RECHERCHE VALIDÉE
   ========================================================= */

function performSearch() {

    /*
 * Si une recherche différée est prévue,
 * on l'annule.
 */
clearTimeout(previewTimer);

const searchTerm =
    searchInput.value.trim();

matches = [];
currentIndex = -1;

if (!searchTerm) {

    restoreOriginalContent();

    searchInfo.textContent = '';

    scrollIndicator.classList.remove(
        'visible'
    );

    isValidated = false;

    return;

}

isValidated = true;

/*
 * Effectuer la recherche.
 */
buildHighlights(
    searchTerm,
    false
);

/*
 * Vérifier si le terme existe réellement
 * dans le contenu de la page.
 */
if (matches.length === 0) {

    searchInfo.textContent =
        'Aucun résultat';

    scrollIndicator.classList.remove(
        'visible'
    );

    return;

}

/*
 * ENREGISTREMENT DANS L'HISTORIQUE
 *
 * Cette instruction est exécutée uniquement
 * si au moins un résultat a été trouvé.
 */
saveSearchToHistory(searchTerm);

/*
 * Initialiser la navigation.
 */
currentIndex = 0;

updateCurrentMatch();

scrollIndicator.classList.add(
    'visible'
);

setTimeout(
    () => {

        scrollIndicator.classList.remove(
            'visible'
        );

    },
    3000
);


}


/* =========================================================
   RESTAURATION
   ========================================================= */

function restoreOriginalContent() {

    content.innerHTML =
        originalContent;


    /*
     * Restaurer le plein écran.
     */
    if (fullscreenColumnClass) {

        const column =
            content.querySelector(
                `.column.${fullscreenColumnClass}`
            );


        if (column) {

            column.classList.add(
                'fullscreen'
            );

        }

    }


    matches = [];

    currentIndex = -1;

}


/* =========================================================
   RÉSULTAT ACTUEL
   ========================================================= */

function updateCurrentMatch() {

    if (
        matches.length === 0
    ) {

        return;

    }


    /*
     * Retirer current de tous les résultats.
     */
    matches.forEach(
        match => {

            match.classList.remove(
                'current'
            );

        }
    );


    if (
        !matches[currentIndex]
    ) {

        return;

    }


    const currentMatch =
        matches[currentIndex];


    currentMatch.classList.add(
        'current'
    );


    searchInfo.textContent =
        `${currentIndex + 1} / ${matches.length}`;


    currentMatch.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
    });

}


/* =========================================================
   NAVIGATION
   ========================================================= */

function navigateMatches(
    direction
) {

    if (
        matches.length === 0
    ) {

        return;

    }


    if (
        direction === 'down'
    ) {

        currentIndex =
            (
                currentIndex + 1
            ) %
            matches.length;

    }


    else if (
        direction === 'up'
    ) {

        currentIndex =
            (
                currentIndex -
                1 +
                matches.length
            ) %
            matches.length;

    }


    updateCurrentMatch();

}


/* =========================================================
   ÉVÉNEMENTS
   ========================================================= */

searchBtn.addEventListener(
    'click',
    () => {

        performSearch();

    }
);


/*
 * Recherche avec délai.
 *
 * Avant :
 *
 * chaque caractère → recherche complète
 *
 * Maintenant :
 *
 * l'utilisateur tape
 *       ↓
 * attente 150 ms
 *       ↓
 * recherche
 */
searchInput.addEventListener(
    'input',
    () => {

        clearTimeout(
            previewTimer
        );


        previewTimer =
            setTimeout(
                () => {

                    previewSearch();

                },
                150
            );

    }
);


searchInput.addEventListener(
    'keydown',
    event => {

        if (
            event.key === 'Enter'
        ) {

            event.preventDefault();

            performSearch();

        }

    }
);


/*
 * ↑ / ↓ partout.
 */
document.addEventListener(
    'keydown',
    event => {

        if (
            matches.length === 0
        ) {

            return;

        }


        if (
            event.key === 'ArrowDown'
        ) {

            event.preventDefault();

            navigateMatches(
                'down'
            );

        }


        else if (
            event.key === 'ArrowUp'
        ) {

            event.preventDefault();

            navigateMatches(
                'up'
            );

        }

    }
);


/* =========================================================
   MOTS ENTIERS
   ========================================================= */

const wholeWordCheckbox =
    document.getElementById(
        'whole-word-only'
    );


if (wholeWordCheckbox) {

    wholeWordCheckbox.addEventListener(
        'change',
        () => {

            if (
                !searchInput.value.trim()
            ) {

                return;

            }


            if (isValidated) {

                performSearch();

            }
            else {

                previewSearch();

            }

        }
    );

}


/* =========================================================
   ACCENTS
   ========================================================= */

const accentCheckbox =
    document.getElementById(
        'respect-accents'
    );


if (accentCheckbox) {

    accentCheckbox.addEventListener(
        'change',
        () => {

            if (
                !searchInput.value.trim()
            ) {

                return;

            }


            if (isValidated) {

                performSearch();

            }
            else {

                previewSearch();

            }

        }
    );

}


/* =========================================================
   MODE PLEIN ÉCRAN DES COLONNES
   ========================================================= */

document.addEventListener(
    'dblclick',
    function (event) {

        const column = event.target.closest(
            '.column.col-1, .column.col-2, .column.col-3'
        );

        /*
         * Le clic n'est pas dans une colonne.
         */
        if (!column) {
            return;
        }

        /*
         * Autoriser uniquement :
         *
         * - clic directement sur .column
         * - clic directement sur .scrollbar
         */
        if (
            event.target !== column &&
            !event.target.classList.contains('scrollbar')
        ) {
            return;
        }

        /*
         * Basculer le plein écran.
         */
        const fullscreen = column.classList.toggle('fullscreen');

        if (fullscreen) {

            /*
             * Mémoriser la colonne.
             */
            if (column.classList.contains('col-1')) {
                fullscreenColumnClass = 'col-1';
            }
            else if (column.classList.contains('col-2')) {
                fullscreenColumnClass = 'col-2';
            }
            else if (column.classList.contains('col-3')) {
                fullscreenColumnClass = 'col-3';
            }

            document.body.style.overflow = 'hidden';

        } else {

            fullscreenColumnClass = null;

            document.body.style.overflow = '';

        }

    }
);


/* ========================================================= MODULE : HISTORIQUE DES RECHERCHES HISTORIQUE MASQUÉ + AUTOCOMPLÉTION ========================================================= */

/* ========================================================= CONFIGURATION ========================================================= */

const HISTORY_CONFIG = {

storageKey: 'guidePython_searchHistory',

maxItems: 10


};

/* ========================================================= ÉLÉMENTS HTML ========================================================= */



const searchSuggestions = document.getElementById('searchSuggestions');

let activeSuggestionIndex = -1;

/* ========================================================= RÉCUPÉRER L'HISTORIQUE ========================================================= */

function getSearchHistory() {

try {

    const history =
        localStorage.getItem(
            HISTORY_CONFIG.storageKey
        );

    if (!history) {

        return [];

    }

    const parsed = JSON.parse(history);

    if (!Array.isArray(parsed)) {

        return [];

    }

    return parsed.filter(
        item =>
            typeof item === 'string' &&
            item.trim().length > 0
    );

}

catch (error) {

    console.error(
        'Erreur de lecture de l\'historique :',
        error
    );

    return [];

}


}

/* ========================================================= SAUVEGARDER L'HISTORIQUE ========================================================= */

function saveSearchHistory(history) {

try {

    localStorage.setItem(
        HISTORY_CONFIG.storageKey,
        JSON.stringify(history)
    );

}

catch (error) {

    console.error(
        'Impossible de sauvegarder l\'historique :',
        error
    );

}


}

/* ========================================================= ENREGISTRER UNE NOUVELLE RECHERCHE ========================================================= */

function saveSearchToHistory(searchTerm) {

const query = searchTerm.trim();

if (!query) {

    return;

}

let history = getSearchHistory();

/*
 * Éviter les doublons.
 */

history = history.filter(
    item =>
        item.toLowerCase() !== query.toLowerCase()
);

/*
 * Ajouter la recherche en première position.
 */

history.unshift(query);

/*
 * Conserver uniquement les 10 dernières recherches.
 */

history = history.slice(
    0,
    HISTORY_CONFIG.maxItems
);

/*
 * Sauvegarder.
 */

saveSearchHistory(history);


}

/* ========================================================= RECHERCHER LES CORRESPONDANCES ========================================================= */

function getMatchingHistory(query) {

if (!query) {

    return [];

}

const history = getSearchHistory();

const normalizedQuery =
    query.trim().toLocaleLowerCase();

return history.filter(item => {

    return item
        .toLocaleLowerCase()
        .startsWith(normalizedQuery);

});


}

/* ========================================================= AFFICHER LES SUGGESTIONS ========================================================= */

function showSearchSuggestions(query) {

const matches =
    getMatchingHistory(query);

searchSuggestions.innerHTML = '';

activeSuggestionIndex = -1;

/*
 * Masquer si aucune correspondance.
 */

if (
    !query.trim() ||
    matches.length === 0
) {

    hideSearchSuggestions();

    return;

}

/*
 * Titre des suggestions.
 */

const label =
    document.createElement('div');

label.className = 'suggestion-label';

label.textContent = 'Suggestions';

searchSuggestions.appendChild(label);

/*
 * Générer les propositions.
 */

matches.forEach((item, index) => {

    const button =
        document.createElement('button');

    button.type = 'button';

    button.className = 'suggestion-item';

    button.setAttribute('role', 'option');

    button.setAttribute(
        'aria-selected',
        'false'
    );

    /*
     * Icône.
     */

    const icon =
        document.createElement('span');

    icon.className = 'suggestion-icon';

    icon.textContent = '⌕';

    /*
     * Texte.
     */

    const text =
        document.createElement('span');

    text.className = 'suggestion-text';

    /*
     * Mettre en évidence les lettres saisies.
     */

    const queryLength = query.trim().length;

    const beginning =
        document.createElement('strong');

    beginning.textContent =
        item.slice(0, queryLength);

    const ending =
        document.createElement('span');

    ending.textContent =
        item.slice(queryLength);

    text.append(
        beginning,
        ending
    );

    button.append(
        icon,
        text
    );

    /*
     * Sélectionner la suggestion.
     */

    button.addEventListener(
        'click',
        () => {

            selectSearchSuggestion(item);

        }
    );

    searchSuggestions.appendChild(button);

});

/*
 * Afficher la fenêtre.
 */

searchSuggestions.hidden = false;


}

/* ========================================================= MASQUER LES SUGGESTIONS ========================================================= */

function hideSearchSuggestions() {

searchSuggestions.hidden = true;

activeSuggestionIndex = -1;


}

/* ========================================================= SÉLECTIONNER UNE SUGGESTION ========================================================= */

function selectSearchSuggestion(query) {

searchInput.value = query;

hideSearchSuggestions();

performSearch();


}

/* ========================================================= NAVIGATION ENTRE LES SUGGESTIONS ========================================================= */

function navigateSuggestions(direction) {

const suggestions =
    searchSuggestions.querySelectorAll(
        '.suggestion-item'
    );

if (
    suggestions.length === 0 ||
    searchSuggestions.hidden
) {

    return false;

}

if (direction === 'down') {

    activeSuggestionIndex++;

    if (
        activeSuggestionIndex >=
        suggestions.length
    ) {

        activeSuggestionIndex = 0;

    }

}

else if (direction === 'up') {

    activeSuggestionIndex--;

    if (activeSuggestionIndex < 0) {

        activeSuggestionIndex =
            suggestions.length - 1;

    }

}

/*
 * Actualiser la sélection.
 */

suggestions.forEach(
    (suggestion, index) => {

        const isActive =
            index === activeSuggestionIndex;

        suggestion.classList.toggle(
            'active',
            isActive
        );

        suggestion.setAttribute(
            'aria-selected',
            String(isActive)
        );

    }
);

return true;


}

/* ========================================================= ÉVÉNEMENT : SAISIE DANS LE CHAMP DE RECHERCHE ========================================================= */

searchInput.addEventListener( 'input', () => {

    const query =
        searchInput.value.trim();

    showSearchSuggestions(query);

}


);

/* ========================================================= ÉVÉNEMENT : NAVIGATION AU CLAVIER ========================================================= */

searchInput.addEventListener( 'keydown', event => {

    /*
     * Flèche vers le bas.
     */

    if (event.key === 'ArrowDown') {

        if (!searchSuggestions.hidden) {

            event.preventDefault();

            navigateSuggestions('down');

        }

    }

    /*
     * Flèche vers le haut.
     */

    else if (event.key === 'ArrowUp') {

        if (!searchSuggestions.hidden) {

            event.preventDefault();

            navigateSuggestions('up');

        }

    }

    /*
     * Entrée.
     */

    else if (event.key === 'Enter') {

        if (
            !searchSuggestions.hidden &&
            activeSuggestionIndex !== -1
        ) {

            event.preventDefault();

            const suggestions =
                searchSuggestions.querySelectorAll(
                    '.suggestion-item'
                );

            const selected =
                suggestions[activeSuggestionIndex];

            if (selected) {

                selected.click();

            }

        }

    }

    /*
     * Échap.
     */

    else if (event.key === 'Escape') {

        hideSearchSuggestions();

    }

}


);

/* ========================================================= FERMER LES SUGGESTIONS EN CLIQUANT AILLEURS ========================================================= */

document.addEventListener( 'click', event => {

    if (
        !searchSuggestions.contains(event.target) &&
        event.target !== searchInput
    ) {

        hideSearchSuggestions();

    }

}


);

/* ========================================================= FERMER LES SUGGESTIONS APRÈS UNE RECHERCHE ========================================================= */

const originalPerformSearch = performSearch;

performSearch = function () {

hideSearchSuggestions();

originalPerformSearch();


};