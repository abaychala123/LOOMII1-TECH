
/* =====================================================
   LOOMII TECH - Student Registration
   Supabase Authentication
   Default role: student
   Default account status: pending_payment

   IMPORTANT:
   The Supabase database trigger creates the profile.
   Do not insert another profile from this JavaScript.
   ===================================================== */

document.addEventListener("DOMContentLoaded", () => {
    const registerForm = document.querySelector("#registerForm");
    const messageBox = document.querySelector("#message");

    if (!registerForm) {
        console.error("Registration form #registerForm was not found.");
        return;
    }

    const submitButton = registerForm.querySelector(
        'button[type="submit"]'
    );

    const originalButtonText = submitButton
        ? submitButton.textContent
        : "Create account";

    function showMessage(message, type = "error") {
        if (!messageBox) {
            alert(message);
            return;
        }

        if (typeof notice === "function") {
            notice(messageBox, message, type);
        } else {
            messageBox.textContent = message;
            messageBox.className = `notice ${type}`;
        }
    }

    function setLoading(loading) {
        if (!submitButton) return;

        submitButton.disabled = loading;
        submitButton.textContent = loading
            ? "Creating account..."
            : originalButtonText;
    }

    function getSupabaseClient() {
        if (typeof db !== "undefined" && db) {
            return db;
        }

        if (window.db) {
            return window.db;
        }

        return null;
    }

    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (submitButton && submitButton.disabled) return;

        const supabaseClient = getSupabaseClient();

        if (!supabaseClient || !supabaseClient.auth) {
            showMessage(
                "Supabase connection is not ready. Check config.js and refresh the page.",
                "error"
            );
            return;
        }

        try {
            const formData = new FormData(registerForm);

            const fullName = String(
                formData.get("full_name") || ""
            ).trim();

            const email = String(
                formData.get("email") || ""
            ).trim().toLowerCase();

            const phone = String(
                formData.get("phone") || ""
            ).trim();

            const password = String(
                formData.get("password") || ""
            );

            const grade = Number(formData.get("grade"));

            // Validate required fields
            if (!fullName || !email || !phone || !password || !grade) {
                showMessage(
                    "Please complete all required fields.",
                    "error"
                );
                return;
            }

            if (fullName.length < 2 || fullName.length > 120) {
                showMessage(
                    "Full name must contain between 2 and 120 characters.",
                    "error"
                );
                return;
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                showMessage(
                    "Please enter a valid email address.",
                    "error"
                );
                return;
            }

            if (password.length < 8) {
                showMessage(
                    "Password must contain at least 8 characters.",
                    "error"
                );
                return;
            }

            if (![9, 10, 11, 12].includes(grade)) {
                showMessage(
                    "Please select Grade 9, 10, 11, or 12.",
                    "error"
                );
                return;
            }

            if (phone.length < 9 || phone.length > 20) {
                showMessage(
                    "Please enter a valid phone number.",
                    "error"
                );
                return;
            }

            setLoading(true);

            // Create the Supabase Auth user.
            // A database trigger should create the profiles row.
            const { data, error } =
                await supabaseClient.auth.signUp({
                    email: email,
                    password: password,
                    options: {
                        data: {
                            full_name: fullName,
                            phone: phone,
                            grade: grade
                        }
                    }
                });

            if (error) {
                console.error("Supabase registration error:", error);

                const errorMessage = String(error.message || "")
                    .toLowerCase();

                if (
                    errorMessage.includes("already registered") ||
                    errorMessage.includes("already exists") ||
                    errorMessage.includes("user already")
                ) {
                    showMessage(
                        "This email may already have an account. Try signing in or use the password reset option. If you believe this is a new email, check Supabase Authentication > Users.",
                        "error"
                    );
                    return;
                }

                if (
                    errorMessage.includes("database error") ||
                    errorMessage.includes("saving new user")
                ) {
                    showMessage(
                        "Supabase could not create your profile. Please check the database trigger and profiles table. Contact the administrator.",
                        "error"
                    );
                    return;
                }

                showMessage(
                    error.message || "Unable to create your account.",
                    "error"
                );
                return;
            }

            if (!data || !data.user) {
                showMessage(
                    "Registration did not return a user. Please try again.",
                    "error"
                );
                return;
            }

            console.log("Registration response:", {
                userId: data.user.id,
                email: data.user.email,
                sessionCreated: Boolean(data.session)
            });

            registerForm.reset();

            if (data.session) {
                showMessage(
                    "Account created successfully! Your account is pending payment. Sign in and follow the instructions to submit your 200 ETB CBE payment.",
                    "success"
                );
            } else {
                showMessage(
                    "Registration submitted. Check your email and confirm your email address. Then sign in to continue with your 200 ETB payment.",
                    "success"
                );
            }

        } catch (error) {
            console.error("Unexpected registration error:", error);

            showMessage(
                error.message || "Something went wrong. Please try again.",
                "error"
            );

        } finally {
            setLoading(false);
        }
    });
});
