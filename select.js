class TextSelector {
    constructor(selector = ".column.col-3") {
        this.selector = selector;
        this.div = null;

        this.isMouseDown = false;
        this.isUpdating = false;
        this.pendingFrame = null;
        this.updateTimer = null;

        this.handleMouseDown = () => {
            this.isMouseDown = true;

            clearTimeout(this.updateTimer);
        };

        this.handleMouseUp = () => {
            this.isMouseDown = false;

            // Attend la stabilisation de la sélection.
            clearTimeout(this.updateTimer);

            this.updateTimer = setTimeout(() => {
                this.update();
            }, 100);
        };

        this.handleSelectionChange = () => {
            if (this.isMouseDown || this.isUpdating) return;
            if (this.pendingFrame) return;

            this.pendingFrame = requestAnimationFrame(() => {
                this.pendingFrame = null;

                if (!this.isMouseDown) {
                    this.update();
                }
            });
        };

        document.addEventListener("mousedown", this.handleMouseDown);
        document.addEventListener("mouseup", this.handleMouseUp);

        document.addEventListener(
            "selectionchange",
            this.handleSelectionChange
        );
    }

    update() {
        if (this.isUpdating || this.isMouseDown) return;

        const selection = window.getSelection();

        if (!selection || !selection.rangeCount || selection.isCollapsed) {
            this.clear();
            return;
        }

        const text = selection.toString();

        if (!text.trim()) {
            this.clear();
            return;
        }

        const range = selection.getRangeAt(0).cloneRange();

        const startElement = this.getElement(range.startContainer);
        const endElement = this.getElement(range.endContainer);

        const column = startElement?.closest(this.selector);

        if (!column || !column.contains(endElement)) {
            this.clear();
            return;
        }

        const div = this.getCommonDiv(
            startElement,
            endElement,
            column
        );

        if (!div) {
            this.clear();
            return;
        }

        this.isUpdating = true;

        try {
            this.clear();

            this.div = div;

            this.selectSameText(div, text, range);

        } catch (error) {
            console.error("TextSelector:", error);
            this.clear();
        } finally {
            this.isUpdating = false;
        }
    }

    getElement(node) {
        if (!node) return null;

        return node.nodeType === Node.ELEMENT_NODE
            ? node
            : node.parentElement;
    }

    getCommonDiv(start, end, column) {
        let element = start;

        while (element && element !== column) {
            if (
                element.tagName === "DIV" &&
                element.contains(end)
            ) {
                return element;
            }

            element = element.parentElement;
        }

        return column.tagName === "DIV" ? column : null;
    }

    selectSameText(div, text, selectedRange) {
        const walker = document.createTreeWalker(
            div,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode(node) {
                    if (
                        !node.nodeValue ||
                        !node.nodeValue.length ||
                        node.parentElement.closest(
                            "script, style, .select, .selection"
                        )
                    ) {
                        return NodeFilter.FILTER_REJECT;
                    }

                    return NodeFilter.FILTER_ACCEPT;
                }
            }
        );

        // 1. Récupération des nœuds texte.
        const nodes = [];
        let fullText = "";

        let node;

        while ((node = walker.nextNode())) {
            const start = fullText.length;

            nodes.push({
                node,
                start,
                end: start + node.nodeValue.length
            });

            fullText += node.nodeValue;
        }

        // 2. Conversion de la sélection en positions globales.
        const startOffset = this.getGlobalOffset(
            nodes,
            selectedRange.startContainer,
            selectedRange.startOffset
        );

        const endOffset = this.getGlobalOffset(
            nodes,
            selectedRange.endContainer,
            selectedRange.endOffset
        );

        if (startOffset === null || endOffset === null) return;

        // 3. Recherche de toutes les occurrences.
        const occurrences = [];

        let index = 0;

        while ((index = fullText.indexOf(text, index)) !== -1) {
            occurrences.push({
                start: index,
                end: index + text.length
            });

            index += Math.max(1, text.length);
        }

        // 4. Répartition des occurrences dans les nœuds texte.
        const replacements = new Map();

        for (const occurrence of occurrences) {
            const isSelected =
                occurrence.start < endOffset &&
                occurrence.end > startOffset;

            for (const item of nodes) {
                const start = Math.max(
                    occurrence.start,
                    item.start
                );

                const end = Math.min(
                    occurrence.end,
                    item.end
                );

                if (start >= end) continue;

                if (!replacements.has(item.node)) {
                    replacements.set(item.node, []);
                }

                replacements.get(item.node).push({
                    start: start - item.start,
                    end: end - item.start,
                    selected: isSelected
                });
            }
        }

        // 5. Reconstruction des nœuds texte.
        for (const [textNode, matches] of replacements) {
            const content = textNode.nodeValue;
            const fragment = document.createDocumentFragment();

            matches.sort((a, b) => a.start - b.start);

            let lastIndex = 0;

            for (const match of matches) {
                if (match.start > lastIndex) {
                    fragment.appendChild(
                        document.createTextNode(
                            content.slice(lastIndex, match.start)
                        )
                    );
                }

                const span = document.createElement("span");

                span.className = match.selected
                    ? "selection"
                    : "select";

                span.textContent = content.slice(
                    match.start,
                    match.end
                );

                fragment.appendChild(span);

                lastIndex = match.end;
            }

            if (lastIndex < content.length) {
                fragment.appendChild(
                    document.createTextNode(
                        content.slice(lastIndex)
                    )
                );
            }

            textNode.replaceWith(fragment);
        }
    }

    getGlobalOffset(nodes, targetNode, offset) {
        // Point situé dans un nœud texte.
        if (targetNode.nodeType === Node.TEXT_NODE) {
            const item = nodes.find(
                entry => entry.node === targetNode
            );

            if (!item) return null;

            return item.start + offset;
        }

        // Point situé dans un élément HTML.
        const children = targetNode.childNodes;

        if (offset < children.length) {
            const child = children[offset];

            const next = nodes.find(item =>
                child === item.node || child.contains?.(item.node)
            );

            if (next) return next.start;
        }

        if (offset > 0) {
            const previousChild = children[offset - 1];

            const previous = [...nodes].reverse().find(item =>
                previousChild === item.node ||
                previousChild.contains?.(item.node)
            );

            if (previous) return previous.end;
        }

        return null;
    }

    clear() {
        if (!this.div) return;

        this.div
            .querySelectorAll("span.select, span.selection")
            .forEach(span => {
                span.replaceWith(
                    document.createTextNode(span.textContent)
                );
            });

        this.div.normalize();

        this.div = null;
    }

    destroy() {
        this.clear();

        clearTimeout(this.updateTimer);

        if (this.pendingFrame) {
            cancelAnimationFrame(this.pendingFrame);
        }

        document.removeEventListener(
            "mousedown",
            this.handleMouseDown
        );

        document.removeEventListener(
            "mouseup",
            this.handleMouseUp
        );

        document.removeEventListener(
            "selectionchange",
            this.handleSelectionChange
        );
    }
}

const textSelector = new TextSelector();
