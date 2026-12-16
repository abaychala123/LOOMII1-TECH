
/* =====================================================
   LOOMII TECH - Authentication and Role Management
   FREE student access
   Roles: admin, student
   No payment verification required
   ===================================================== */

async function requireRole(allowedRoles = []) {

    // Check authenticated user
    const { data: authData, error: authError } =
        await db.auth.getUser();

    if (authError || !authData.user) {
        window.location.href = "login.html";
        return null;
    }

    // Load user profile
    const { data: profile, error } = await db
        .from("profiles")
        .select("*")
        .eq("id", authData.user.id)
        .single();

    if (error || !profile) {
        console.error("Profile loading error:", error);

        alert("Profile not found. Please contact the administrator.");

        await db.auth.signOut();

        window.location.href = "login.html";
        return null;
    }

    // Check user role
    if (!allowedRoles.includes(profile.role)) {
        alert("You do not have permission to access this page.");

        window.location.href = "index.html";
        return null;
    }

    // Admin account security
    if (
        profile.role === "admin" &&
        profile.account_status !== "approved"
    ) {
        alert("Admin account is not approved.");

        await db.auth.signOut();

        window.location.href = "login.html";
        return null;
    }

    // Students no longer need payment approval.
    // Suspended accounts remain blocked.
    if (
        profile.role === "student" &&
        profile.account_status === "suspended"
    ) {
        alert("Your student account is suspended. Contact the administrator.");

        await db.auth.signOut();

        window.location.href = "login.html";
        return null;
    }

    return profile;
}


// Logout
async function logout() {

    const { error } = await db.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    window.location.href = "login.html";
}


// Profile widget
async function setupProfileWidget(profile) {

    const widget = document.getElementById("profileWidget");

    if (!widget) return;

    widget.textContent =
        profile.full_name || profile.email || "User";
}
