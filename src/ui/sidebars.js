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
}

function updateRightSidebarAvailability() {
    const btn = document.getElementById("right-sidebar-toggle");
    const rightSidebar = document.getElementById("right-sidebar");
    const mainContent = document.getElementById("main-content");
    if (!btn || !rightSidebar || !mainContent) return;
    btn.classList.remove("hidden");
    if (!window.rightSidebarVisible) {
        rightSidebar.classList.add("hidden");
        mainContent.classList.remove("with-right-sidebar");
    }
}

function toggleRightSidebar() {
    const rightSidebar = document.getElementById("right-sidebar");
    const mainContent = document.getElementById("main-content");
    if (!rightSidebar || !mainContent) return;
    window.rightSidebarVisible = !window.rightSidebarVisible;
    rightSidebar.classList.toggle("hidden", !window.rightSidebarVisible);
    if (window.innerWidth > 768) {
        mainContent.classList.toggle(
            "with-right-sidebar",
            window.rightSidebarVisible,
        );
    }
}

function toggleSidebar() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebar-overlay");
    const mainContent = document.getElementById("main-content");
    if (!sidebar || !overlay || !mainContent) return;

    window.sidebarVisible = !window.sidebarVisible;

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
