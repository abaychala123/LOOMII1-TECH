
/* =====================================================
   common.js
   Shared functions for LOOMII TECH
   FREE STUDENT ACCESS
   ===================================================== */

// DOM selector
const $ = (s, root = document) => root.querySelector(s);

// Escape HTML
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
}[c]));

// Show notification
function notice(el, msg, type = "info") {
    if (el) {
        el.textContent = msg;
        el.className = "notice " + type;
    }
}

// Get current logged-in user's profile
async function currentProfile() {

    const { data: { user }, error: authError } =
        await db.auth.getUser();

    if (authError || !user) {
        location.href = "./login.html";
        return null;
    }

    const { data, error } = await db
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

    if (error || !data) {
        console.error("Profile loading error:", error);
        throw new Error("Could not load your account profile.");
    }

    return data;
}

// Check user role
async function requireRole(roles) {

    const p = await currentProfile();

    if (!p) return null;

    if (!roles.includes(p.role)) {

        location.href =
            p.role === "admin"
                ? "./admin.html"
                : "./student.html";

        return null;
    }

    return p;
}

// Logout
async function logout() {

    await db.auth.signOut();

    location.href = "./index.html";
}

// Require a student account.
// No payment approval is required.
async function requireApprovedStudent() {

    const p = await requireRole(["student"]);

    if (!p) return null;

    // Block suspended accounts
    if (p.account_status === "suspended") {

        await db.auth.signOut();

        alert(
            "Your account has been suspended. Contact the administrator."
        );

        location.href = "./login.html";

        return null;
    }

    // Free student access
    return p;
}

// Shared profile-photo control used by student and admin dashboards.
async function setupProfileWidget(profile, nameElementId) {

    const host = document.querySelector("#profileWidget");

    if (!host || !profile) return;

    const displayName =
        profile.full_name ||
        (profile.role === "admin" ? "Administrator" : "Student");

    const initial =
        displayName.trim().charAt(0).toUpperCase() || "?";

    host.innerHTML = `
        <div class="profile-control">

            <img
                id="profileAvatar"
                class="profile-avatar"
                src="${profile.avatar_url ? esc(profile.avatar_url) : ""}"
                alt="Profile picture"
                ${profile.avatar_url ? "" : "hidden"}
            >

            <span
                id="profileInitial"
                class="profile-initial"
                ${profile.avatar_url ? "hidden" : ""}
            >
                ${esc(initial)}
            </span>

            <div class="profile-details">
                <strong>${esc(displayName)}</strong>
                <label class="upload-photo" for="avatarFile">
                    Change photo
                </label>
            </div>

            <input
                id="avatarFile"
                class="visually-hidden"
                type="file"
                accept="image/png,image/jpeg,image/webp"
            >

        </div>

        <small
            id="avatarMessage"
            class="avatar-message"
            role="status"
        ></small>
    `;

    const fileInput = host.querySelector("#avatarFile");

    fileInput.addEventListener("change", async () => {

        const file = fileInput.files?.[0];

        if (!file) return;

        const msg = host.querySelector("#avatarMessage");

        // Validate image type
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {

            msg.textContent = "Choose a JPG, PNG, or WebP image.";

            fileInput.value = "";

            return;
        }

        // Maximum 3 MB
        if (file.size > 3 * 1024 * 1024) {

            msg.textContent = "Image must be 3 MB or smaller.";

            fileInput.value = "";

            return;
        }

        msg.textContent = "Uploading photo...";

        try {

            const ext =
                file.type === "image/png"
                    ? "png"
                    : file.type === "image/webp"
                        ? "webp"
                        : "jpg";

            const path = `${profile.id}/avatar.${ext}`;

            // Upload image to Supabase Storage
            const { error: uploadError } = await db.storage
                .from("profile-pictures")
                .upload(path, file, {
                    upsert: true,
                    contentType: file.type,
                    cacheControl: "3600"
                });

            if (uploadError) throw uploadError;

            // Get public image URL
            const { data: publicData } = db.storage
                .from("profile-pictures")
                .getPublicUrl(path);

            const avatarUrl =
                `${publicData.publicUrl}?v=${Date.now()}`;

            // Save avatar URL securely
            const { error: updateError } = await db.rpc(
                "set_my_profile_avatar",
                {
                    p_avatar_url: avatarUrl
                }
            );

            if (updateError) throw updateError;

            // Update displayed photo
            const img = host.querySelector("#profileAvatar");

            img.src = avatarUrl;
            img.hidden = false;

            host.querySelector("#profileInitial").hidden = true;

            msg.textContent = "Profile picture updated.";

        } catch (err) {

            console.error("Avatar upload error:", err);

            msg.textContent =
                err.message || "Could not upload profile picture.";

        }

        fileInput.value = "";

    });

}
