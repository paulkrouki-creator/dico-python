const files = [ "general.html", "definitions.html", "code.html" ];

const files_class = [ "column col-1", "column col-2", "column col-3" ];

// ========================= // CHARGEMENT FICHIERS // =========================

document.addEventListener("DOMContentLoaded", async () => {

    const loadingPromises = files.map(async (file, i) => {

        const column = document.getElementsByClassName(files_class[i])[0];

        try {

            const response = await fetch(file);

            if (!response.ok) {
                throw new Error(
                    `Erreur HTTP ${response.status} : ${file}`
                );
            }

            const htmlContent = await response.text();

            column.innerHTML = htmlContent;

            console.log(`${file} chargé avec succès.`);

        } catch (error) {

            console.error(`Erreur de chargement de ${file} :`, error);

            column.innerHTML = `
                <p style="color:red;">
                    Erreur de chargement : ${file}
                    <br>
                    ${error.message}
                </p>
            `;

        }

    });

    // Attendre que chaque fichier ait terminé son chargement,
    // qu'il ait réussi ou échoué.

    await Promise.allSettled(loadingPromises);

    // =========================================
    // INFORMER search.js QUE LE CHARGEMENT
    // EST TERMINÉ
    // =========================================

    document.dispatchEvent(
        new Event("filesLoaded")
    );

    console.log("Chargement de tous les fichiers terminé.");


});
