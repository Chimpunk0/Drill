// Interactive handlers for cloze word-bank slots and word-order tile exercises.

let interactiveBound = false;
let activeDragPayload = null;

function getInteractiveScope(el) {
    return el?.closest(".question, .fc-interactive-card") || null;
}

function isFlashcardScope(scope) {
    return Boolean(scope?.closest("#flashcard-view"));
}

function notifyInteractiveChange(scope) {
    if (!scope) return;
    if (isFlashcardScope(scope)) {
        window.saveFlashcardProgress?.();
        return;
    }
    window.saveAnswers?.();
    window.updateQuizProgress?.();
}

function syncClozeWordBankStates(scope) {
    if (!scope) return;
    const bank = scope.querySelector(".cloze-word-bank-slots");
    if (!bank) return;
    const reusable = bank.dataset.bankReusable === "true";
    const usedCounts = new Map();
    scope.querySelectorAll(".cloze-slot").forEach((slot) => {
        const val = (slot.dataset.value || "").trim();
        if (val) {
            usedCounts.set(val, (usedCounts.get(val) || 0) + 1);
        }
    });
    const remaining = new Map(usedCounts);
    bank.querySelectorAll(".cloze-bank-chip").forEach((chip) => {
        if (reusable) {
            chip.classList.remove("is-used");
            return;
        }
        const val = (chip.dataset.bankValue || "").trim();
        const count = remaining.get(val) || 0;
        if (count > 0) {
            chip.classList.add("is-used");
            remaining.set(val, count - 1);
        } else {
            chip.classList.remove("is-used");
        }
    });
}

function clearClozeBlankVisualState(control) {
    const wrap = control?.closest(".cloze-blank-wrap");
    if (!wrap) return;
    wrap.classList.remove("is-correct", "is-wrong", "is-unanswered");
    control.classList.remove("correct", "wrong");
    const badge = wrap.querySelector(".cloze-blank-badge");
    if (badge) badge.textContent = "";
    const correction = wrap.querySelector(".cloze-blank-correction");
    if (correction) {
        correction.hidden = true;
        correction.textContent = "";
    }
}

function setClozeSlotValue(slotEl, value, { silent = false } = {}) {
    if (!slotEl) return;
    const next = String(value || "").trim();
    slotEl.dataset.value = next;
    slotEl.draggable = Boolean(next);
    slotEl.classList.toggle("is-filled", Boolean(next));
    const textEl = slotEl.querySelector(".cloze-slot-text");
    if (textEl) {
        textEl.textContent = next || "...";
    }
    clearClozeBlankVisualState(slotEl);
    const scope = getInteractiveScope(slotEl);
    syncClozeWordBankStates(scope);
    if (!silent) {
        notifyInteractiveChange(scope);
    }
}

function setActiveClozeSlot(scope, slotEl) {
    if (!scope) return;
    scope.querySelectorAll(".cloze-slot.is-active").forEach((el) => {
        if (el !== slotEl) el.classList.remove("is-active");
    });
    if (slotEl) {
        slotEl.classList.add("is-active");
    }
}

function updateWordOrderPlaceholder(itemEl) {
    const tray = itemEl?.querySelector("[data-order-tray]");
    if (!tray) return;
    const placeholder = tray.querySelector(".word-order-tray-placeholder");
    if (!placeholder) return;
    const hasTiles = Boolean(tray.querySelector(".word-order-tile"));
    placeholder.hidden = hasTiles;
}

function clearWordOrderItemVisualState(itemEl) {
    if (!itemEl) return;
    itemEl.classList.remove("is-correct", "is-wrong", "is-unanswered");
    itemEl.querySelectorAll(".word-order-tile").forEach((tile) => {
        tile.classList.remove("tile-correct", "tile-wrong");
    });
    const fb = itemEl.querySelector(".word-order-item-feedback");
    if (fb) {
        fb.hidden = true;
        fb.innerHTML = "";
    }
}

function moveWordOrderTile(itemEl, tileEl, destination, insertBeforeEl = null, { silent = false } = {}) {
    if (!itemEl || !tileEl || !destination) return;
    if (insertBeforeEl && insertBeforeEl.parentElement === destination && insertBeforeEl !== tileEl) {
        destination.insertBefore(tileEl, insertBeforeEl);
    } else {
        destination.appendChild(tileEl);
    }
    updateWordOrderPlaceholder(itemEl);
    clearWordOrderItemVisualState(itemEl);
    if (!silent) {
        notifyInteractiveChange(getInteractiveScope(itemEl));
    }
}

function resetWordOrderItem(itemEl, { silent = false } = {}) {
    if (!itemEl) return;
    const tray = itemEl.querySelector("[data-order-tray]");
    const pool = itemEl.querySelector("[data-order-pool]");
    if (!tray || !pool) return;
    Array.from(tray.querySelectorAll(".word-order-tile")).forEach((tile) => {
        pool.appendChild(tile);
    });
    updateWordOrderPlaceholder(itemEl);
    clearWordOrderItemVisualState(itemEl);
    if (!silent) {
        notifyInteractiveChange(getInteractiveScope(itemEl));
    }
}

function getWordOrderItemIndices(itemEl) {
    const tray = itemEl?.querySelector("[data-order-tray]");
    if (!tray) return [];
    return Array.from(tray.querySelectorAll(".word-order-tile")).map((tile) =>
        Number(tile.dataset.tokenIdx),
    );
}

function setWordOrderItemIndices(itemEl, indices, { silent = true } = {}) {
    if (!itemEl || !Array.isArray(indices)) return;
    const tray = itemEl.querySelector("[data-order-tray]");
    const pool = itemEl.querySelector("[data-order-pool]");
    if (!tray || !pool) return;
    resetWordOrderItem(itemEl, { silent: true });
    indices.forEach((idx) => {
        const tile = pool.querySelector(`.word-order-tile[data-token-idx="${idx}"]`);
        if (tile) tray.appendChild(tile);
    });
    updateWordOrderPlaceholder(itemEl);
    if (!silent) {
        notifyInteractiveChange(getInteractiveScope(itemEl));
    }
}

function bindInteractiveQuestionEvents() {
    if (interactiveBound) return;
    interactiveBound = true;

    document.addEventListener("click", (e) => {
        if (e.target.closest(".quiz-editor-overlay")) return;

        // 1. Word-bank chip click -> place into active or first empty slot
        const chip = e.target.closest(".cloze-bank-chip");
        if (chip) {
            const scope = getInteractiveScope(chip);
            if (!scope || scope.dataset.locked === "true") return;
            const bank = chip.closest(".cloze-word-bank-slots");
            const reusable = bank?.dataset.bankReusable === "true";
            if (!reusable && chip.classList.contains("is-used")) return;

            const activeSlot = scope.querySelector(".cloze-slot.is-active");
            const targetSlot =
                activeSlot ||
                Array.from(scope.querySelectorAll(".cloze-slot")).find(
                    (slot) => !(slot.dataset.value || "").trim(),
                );
            if (!targetSlot) return;
            setClozeSlotValue(targetSlot, chip.dataset.bankValue || "");
            targetSlot.classList.remove("is-active");
            // Advance active indicator to next empty slot if user had explicitly selected one
            if (activeSlot) {
                const nextEmpty = Array.from(scope.querySelectorAll(".cloze-slot")).find(
                    (slot) => !(slot.dataset.value || "").trim(),
                );
                if (nextEmpty) setActiveClozeSlot(scope, nextEmpty);
            }
            return;
        }

        // 2. Cloze slot click -> if filled, clear it; if empty, toggle active target
        const slot = e.target.closest(".cloze-slot");
        if (slot) {
            const scope = getInteractiveScope(slot);
            if (!scope || scope.dataset.locked === "true") return;
            if ((slot.dataset.value || "").trim()) {
                setClozeSlotValue(slot, "");
                setActiveClozeSlot(scope, slot);
            } else if (slot.classList.contains("is-active")) {
                slot.classList.remove("is-active");
            } else {
                setActiveClozeSlot(scope, slot);
            }
            return;
        }

        // 3. Word-order reset button
        const resetBtn = e.target.closest("[data-order-reset]");
        if (resetBtn) {
            const itemEl = resetBtn.closest(".word-order-item");
            const scope = getInteractiveScope(itemEl);
            if (!itemEl || scope?.dataset.locked === "true") return;
            resetWordOrderItem(itemEl);
            return;
        }

        // 4. Word-order tile click -> move between pool and tray
        const tile = e.target.closest(".word-order-tile");
        if (tile) {
            const itemEl = tile.closest(".word-order-item");
            const scope = getInteractiveScope(itemEl);
            if (!itemEl || scope?.dataset.locked === "true") return;
            const tray = itemEl.querySelector("[data-order-tray]");
            const pool = itemEl.querySelector("[data-order-pool]");
            if (!tray || !pool) return;
            if (tile.parentElement === pool) {
                moveWordOrderTile(itemEl, tile, tray);
            } else {
                moveWordOrderTile(itemEl, tile, pool);
            }
            return;
        }
    });

    document.addEventListener("keydown", (e) => {
        const slot = e.target.closest?.(".cloze-slot");
        if (slot && (e.key === "Backspace" || e.key === "Delete")) {
            const scope = getInteractiveScope(slot);
            if (scope?.dataset.locked === "true") return;
            e.preventDefault();
            setClozeSlotValue(slot, "");
        }
    });

    // Clear inline evaluation state when editing cloze inputs or selects
    document.addEventListener("input", (e) => {
        if (e.target.matches?.(".cloze-input")) {
            clearClozeBlankVisualState(e.target);
        }
    });
    document.addEventListener("change", (e) => {
        if (e.target.matches?.(".cloze-select")) {
            clearClozeBlankVisualState(e.target);
        }
    });

    // Drag & Drop for cloze bank chips/slots AND word-order tiles
    document.addEventListener("dragstart", (e) => {
        const chip = e.target.closest?.(".cloze-bank-chip");
        if (chip) {
            const scope = getInteractiveScope(chip);
            if (!scope || scope.dataset.locked === "true") {
                e.preventDefault();
                return;
            }
            activeDragPayload = {
                kind: "cloze-chip",
                scope,
                value: chip.dataset.bankValue || "",
            };
            chip.classList.add("is-dragging");
            e.dataTransfer?.setData("text/plain", chip.dataset.bankValue || "");
            return;
        }

        const slot = e.target.closest?.(".cloze-slot");
        if (slot && (slot.dataset.value || "").trim()) {
            const scope = getInteractiveScope(slot);
            if (!scope || scope.dataset.locked === "true") {
                e.preventDefault();
                return;
            }
            activeDragPayload = {
                kind: "cloze-slot",
                scope,
                sourceSlot: slot,
                value: slot.dataset.value || "",
            };
            slot.classList.add("is-dragging");
            e.dataTransfer?.setData("text/plain", slot.dataset.value || "");
            return;
        }

        const tile = e.target.closest?.(".word-order-tile");
        if (tile) {
            const itemEl = tile.closest(".word-order-item");
            const scope = getInteractiveScope(itemEl);
            if (!itemEl || scope?.dataset.locked === "true") {
                e.preventDefault();
                return;
            }
            activeDragPayload = {
                kind: "word-order-tile",
                itemEl,
                tileEl: tile,
            };
            tile.classList.add("is-dragging");
            e.dataTransfer?.setData("text/plain", tile.dataset.token || "");
        }
    });

    document.addEventListener("dragend", () => {
        document.querySelectorAll(".is-dragging, .is-drag-over").forEach((el) => {
            el.classList.remove("is-dragging", "is-drag-over");
        });
        activeDragPayload = null;
    });

    document.addEventListener("dragover", (e) => {
        if (!activeDragPayload) return;

        if (activeDragPayload.kind === "cloze-chip" || activeDragPayload.kind === "cloze-slot") {
            const slot = e.target.closest?.(".cloze-slot");
            if (slot && getInteractiveScope(slot) === activeDragPayload.scope) {
                e.preventDefault();
                slot.classList.add("is-drag-over");
            }
            return;
        }

        if (activeDragPayload.kind === "word-order-tile") {
            const dropZone = e.target.closest?.("[data-order-tray], [data-order-pool]");
            if (dropZone && dropZone.closest(".word-order-item") === activeDragPayload.itemEl) {
                e.preventDefault();
                dropZone.classList.add("is-drag-over");
            }
        }
    });

    document.addEventListener("dragleave", (e) => {
        const el = e.target.closest?.(".cloze-slot, [data-order-tray], [data-order-pool]");
        if (el) el.classList.remove("is-drag-over");
    });

    document.addEventListener("drop", (e) => {
        if (!activeDragPayload) return;

        if (activeDragPayload.kind === "cloze-chip" || activeDragPayload.kind === "cloze-slot") {
            const targetSlot = e.target.closest?.(".cloze-slot");
            if (!targetSlot || getInteractiveScope(targetSlot) !== activeDragPayload.scope) return;
            e.preventDefault();
            targetSlot.classList.remove("is-drag-over");
            if (activeDragPayload.kind === "cloze-slot" && activeDragPayload.sourceSlot !== targetSlot) {
                const prevTargetVal = targetSlot.dataset.value || "";
                setClozeSlotValue(targetSlot, activeDragPayload.value, { silent: true });
                setClozeSlotValue(activeDragPayload.sourceSlot, prevTargetVal);
            } else if (activeDragPayload.kind === "cloze-chip") {
                setClozeSlotValue(targetSlot, activeDragPayload.value);
            }
            return;
        }

        if (activeDragPayload.kind === "word-order-tile") {
            const dropZone = e.target.closest?.("[data-order-tray], [data-order-pool]");
            if (!dropZone || dropZone.closest(".word-order-item") !== activeDragPayload.itemEl) return;
            e.preventDefault();
            dropZone.classList.remove("is-drag-over");
            const overTile = e.target.closest?.(".word-order-tile");
            if (overTile && overTile.parentElement === dropZone && overTile !== activeDragPayload.tileEl) {
                const rect = overTile.getBoundingClientRect();
                const insertAfter = e.clientX > rect.left + rect.width / 2;
                moveWordOrderTile(
                    activeDragPayload.itemEl,
                    activeDragPayload.tileEl,
                    dropZone,
                    insertAfter ? overTile.nextSibling : overTile,
                );
            } else {
                moveWordOrderTile(activeDragPayload.itemEl, activeDragPayload.tileEl, dropZone);
            }
        }
    });
}

const interactiveApi = {
    syncClozeWordBankStates,
    clearClozeBlankVisualState,
    setClozeSlotValue,
    updateWordOrderPlaceholder,
    clearWordOrderItemVisualState,
    moveWordOrderTile,
    resetWordOrderItem,
    getWordOrderItemIndices,
    setWordOrderItemIndices,
    bindInteractiveQuestionEvents,
};

if (typeof window !== "undefined") {
    Object.assign(window, interactiveApi);
}

export {
    syncClozeWordBankStates,
    clearClozeBlankVisualState,
    setClozeSlotValue,
    updateWordOrderPlaceholder,
    clearWordOrderItemVisualState,
    moveWordOrderTile,
    resetWordOrderItem,
    getWordOrderItemIndices,
    setWordOrderItemIndices,
    bindInteractiveQuestionEvents,
};
