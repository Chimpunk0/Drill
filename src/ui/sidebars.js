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
        rightSidebar.classList.remove("paper-ready", "paper-opening", "paper-closing");
        rightSidebar.dataset.paperFrame = "start";
        mainContent.classList.remove("with-right-sidebar");
    }
}

const rightSidebarFrameTimers = [];

function clearRightSidebarFrameTimers() {
    while (rightSidebarFrameTimers.length > 0) {
        clearTimeout(rightSidebarFrameTimers.pop());
    }
}

function stepRightSidebarPaper(rightSidebar, frames, duration, onComplete) {
    clearRightSidebarFrameTimers();
    rightSidebar.classList.remove("paper-ready", "paper-opening", "paper-closing");
    rightSidebar.dataset.paperFrame = frames[0].frame;

    frames.forEach(({ frame, at }) => {
        const timer = setTimeout(() => {
            rightSidebar.dataset.paperFrame = frame;
        }, at);
        rightSidebarFrameTimers.push(timer);
    });

    const doneTimer = setTimeout(() => {
        onComplete();
        clearRightSidebarFrameTimers();
    }, duration);
    rightSidebarFrameTimers.push(doneTimer);
}

function playRightSidebarPaperMotion(rightSidebar, className) {
    rightSidebar.classList.remove("paper-ready", "paper-opening", "paper-closing");
    void rightSidebar.offsetWidth;
    rightSidebar.classList.add(className);
}

function toggleRightSidebar() {
    const rightSidebar = document.getElementById("right-sidebar");
    const mainContent = document.getElementById("main-content");
    if (!rightSidebar || !mainContent) return;

    const willOpen = !window.rightSidebarVisible;
    window.rightSidebarVisible = willOpen;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        clearRightSidebarFrameTimers();
        rightSidebar.classList.remove(
            "paper-ready",
            "paper-opening",
            "paper-closing",
        );
        rightSidebar.classList.toggle("hidden", !willOpen);
        rightSidebar.dataset.paperFrame = "end";
        if (willOpen) {
            rightSidebar.classList.add("paper-ready");
            if (window.innerWidth > 1100) {
                mainContent.classList.add("with-right-sidebar");
            }
        } else {
            rightSidebar.dataset.paperFrame = "start";
            if (window.innerWidth > 1100) {
                mainContent.classList.remove("with-right-sidebar");
            }
        }
        return;
    }

    if (willOpen) {
        rightSidebar.classList.remove("hidden");
        rightSidebar.classList.remove("paper-ready");
        // Paper frames are ordered 56_8 -> 56_7 -> paper-sidebar.
        stepRightSidebarPaper(
            rightSidebar,
            [
                { frame: "start", at: 0 },
                { frame: "middle", at: 220 },
                { frame: "end", at: 440 },
            ],
            680,
            () => {
                rightSidebar.classList.remove("paper-opening");
                rightSidebar.dataset.paperFrame = "end";
                rightSidebar.classList.add("paper-ready");
            },
        );
        playRightSidebarPaperMotion(rightSidebar, "paper-opening");
        if (window.innerWidth > 1100) {
            mainContent.classList.add("with-right-sidebar");
        }
    } else {
        rightSidebar.classList.remove("paper-ready");
        stepRightSidebarPaper(
            rightSidebar,
            [
                { frame: "end", at: 0 },
                { frame: "middle", at: 180 },
                { frame: "start", at: 360 },
            ],
            520,
            () => {
                rightSidebar.classList.remove("paper-closing");
                rightSidebar.classList.add("hidden");
                rightSidebar.dataset.paperFrame = "start";
            },
        );
        playRightSidebarPaperMotion(rightSidebar, "paper-closing");
        if (window.innerWidth > 1100) {
            mainContent.classList.remove("with-right-sidebar");
        }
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
