function initResponsiveSidebar() {
    const sidebar = document.getElementById("sidebar");
    const mainContent = document.getElementById("main-content");

    if (!sidebar || !mainContent) {
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", initResponsiveSidebar, {
                once: true,
            });
        }
        return;
    }

    if (window.innerWidth > 768) return;
    window.sidebarVisible = false;
    sidebar.classList.add("hidden");
    mainContent.classList.add("full-width");
    document.getElementById("menu-toggle")?.setAttribute("aria-expanded", "false");
}

function updateRightSidebarAvailability() {
    const btn = document.getElementById("right-sidebar-toggle");
    const rightSidebar = document.getElementById("right-sidebar");
    const mainContent = document.getElementById("main-content");
    if (!btn || !rightSidebar || !mainContent) return;
    btn.classList.remove("hidden");
    if (!window.rightSidebarVisible) {
        rightSidebar.classList.add("hidden");
        btn.setAttribute("aria-pressed", "false");
        mainContent.classList.remove("with-right-sidebar");
    }
}

let leftSidebarAutoHidden = false;

function toggleRightSidebar() {
    const rightSidebar = document.getElementById("right-sidebar");
    const mainContent = document.getElementById("main-content");
    const toggleBtn = document.getElementById("right-sidebar-toggle");
    if (!rightSidebar || !mainContent) return;

    const willOpen = !window.rightSidebarVisible;
    window.rightSidebarVisible = willOpen;

    // On narrower desktops both panels squeeze the sheet, so the left one
    // steps aside while Structure is open and comes back when it closes.
    const isNarrowDesktop = window.innerWidth > 1100 && window.innerWidth <= 1320;
    if (willOpen && isNarrowDesktop && window.sidebarVisible) {
        leftSidebarAutoHidden = true;
        toggleSidebar();
    } else if (!willOpen && leftSidebarAutoHidden) {
        leftSidebarAutoHidden = false;
        if (!window.sidebarVisible) toggleSidebar();
    }

    // The slide in/out is a CSS transition on `.hidden`.
    rightSidebar.classList.toggle("hidden", !willOpen);
    toggleBtn?.setAttribute("aria-pressed", willOpen ? "true" : "false");
    if (window.innerWidth > 1100) {
        mainContent.classList.toggle("with-right-sidebar", willOpen);
    }
    if (willOpen) {
        // Scroll the tree so the section you are reading is in view.
        requestAnimationFrame(() => {
            rightSidebar
                .querySelector(".tree-toggle.active")
                ?.scrollIntoView({ block: "nearest" });
        });
    }
}

function toggleSidebar() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebar-overlay");
    const mainContent = document.getElementById("main-content");
    if (!sidebar || !overlay || !mainContent) return;

    window.sidebarVisible = !window.sidebarVisible;
    document
        .getElementById("menu-toggle")
        ?.setAttribute("aria-expanded", String(window.sidebarVisible));

    if (window.sidebarVisible) {
        sidebar.classList.remove("hidden");
        if (window.innerWidth <= 768) {
            overlay.classList.add("visible");
        } else {
            mainContent.classList.remove("full-width");
        }
    } else {
        sidebar.classList.add("hidden");
        overlay.classList.remove("visible");
        if (window.innerWidth > 768) {
            mainContent.classList.add("full-width");
        }
    }
    updateRightSidebarAvailability();
}

export {
    initResponsiveSidebar,
    updateRightSidebarAvailability,
    toggleRightSidebar,
    toggleSidebar,
};
