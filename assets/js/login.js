
/* =====================================================
   login.js
   FREE Student and Admin Login
   LOOMII TECH · GRADES 9–12
   ===================================================== */

const loginForm = document.querySelector("#loginForm");

if (loginForm) {

    loginForm.addEventListener("submit", async (e) => {

        e.preventDefault();

        const form = e.currentTarget;
        const msg = document.querySelector("#message");
        const button = form.querySelector('button[type="submit"]');

        try {

            // Check Supabase connection
            if (!window.db) {
                throw new Error(
                    "Database connection is not ready. Refresh the page."
                );
            }

            // Get form values
            const f = new FormData(form);

            const email = String(f.get("email") || "")
                .trim()
                .toLowerCase();

            const password = String(f.get("password") || "");

            if (!email || !password) {
                notice(
                    msg,
                    "Enter your email and password.",
                    "error"
                );
                return;
            }

            // Disable button
            if (button) {
                button.disabled = true;
                button.textContent = "Signing in...";
            }

            // Sign in with Supabase
            const { data, error } = await db.auth.signInWithPassword({
                email,
                password
            });

            if (error) {
                console.error("Login error:", error);

                notice(msg, error.message, "error");
                return;
            }

            if (!data.user) {
                notice(
                    msg,
                    "Unable to find your account.",
                    "error"
                );
                return;
            }

            // Load user profile
            const { data: profile, error: profileError } = await db
                .from("profiles")
                .select("*")
                .eq("id", data.user.id)
                .single();

            if (profileError || !profile) {
                console.error("Profile error:", profileError);

                notice(
                    msg,
                    "Your account exists, but your profile could not be loaded. Contact the administrator.",
                    "error"
                );

                return;
            }

            // ADMIN LOGIN
            if (profile.role === "admin") {

                if (profile.account_status !== "approved") {
                    await db.auth.signOut();

                    notice(
                        msg,
                        "Your admin account is not approved.",
                        "error"
                    );
                    return;
                }

                location.href = "./admin.html";
                return;
            }

            // STUDENT LOGIN
            if (profile.role === "student") {

                // Block suspended accounts
                if (profile.account_status === "suspended") {

                    await db.auth.signOut();

                    notice(
                        msg,
                        "Your account has been suspended. Contact the administrator.",
                        "error"
                    );

                    return;
                }

                // Free student access
                location.href = "./student.html";
                return;
            }

            // Unknown role
            await db.auth.signOut();

            notice(
                msg,
                "Your account role is not recognized.",
                "error"
            );

        } catch (error) {

            console.error("Unexpected login error:", error);

            notice(
                msg,
                error.message || "Something went wrong. Please try again.",
                "error"
            );

        } finally {

            if (button) {
                button.disabled = false;
                button.textContent = "Sign in";
            }

        }

    });

}
