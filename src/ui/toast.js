// ─── Sticky-note toast notifications ─────────────────────────────────────
let toastTimer = null;

function ensureToastHost() {
    let host = document.getElementById("toast-host");
    if (!host) {
        host = document.createElement("div");
        host.id = "toast-host";
        host.setAttribute("role", "status");
        host.setAttribute("aria-live", "polite");
        document.body.appendChild(host);
    }
    return host;
}

document.addEventListener("DOMContentLoaded", ensureToastHost);

function showToast(message, { action } = {}) {
    const host = ensureToastHost();
    host.innerHTML = "";

    const toast = document.createElement("div");
    toast.className = "toast";

    const text = document.createElement("span");
    text.textContent = message;
    toast.appendChild(text);

    if (action && typeof action.onClick === "function") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "toast-action";
        btn.textContent = action.label || "OK";
        btn.addEventListener("click", () => {
            action.onClick();
            host.innerHTML = "";
            clearTimeout(toastTimer);
        });
        toast.appendChild(btn);
    }

    host.appendChild(toast);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        host.innerHTML = "";
    }, action ? 7000 : 4000);
}

Object.assign(window, { showToast });

export { showToast };
