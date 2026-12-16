
(async () => {
    try {
        // Check logged-in student account
        const { data: authData, error: authError } = await db.auth.getUser();

        if (authError || !authData.user) {
            window.location.href = "./login.html";
            return;
        }

        // Load student profile
        const { data: p, error: profileError } = await db
            .from("profiles")
            .select("*")
            .eq("id", authData.user.id)
            .single();

        if (profileError || !p) {
            notice($("#subjectGrid"), "Student profile not found.", "error");
            return;
        }

        // Only student accounts can access this dashboard
        if (p.role !== "student") {
            window.location.href = "./index.html";
            return;
        }

        // Block suspended accounts only
        if (p.account_status === "suspended") {
            await db.auth.signOut();
            alert("Your account has been suspended. Contact the administrator.");
            window.location.href = "./login.html";
            return;
        }

        // Display profile
        await setupProfileWidget(p);

        // Free student access
        $("#status").textContent =
            `Grade ${p.grade} · Free student account`;

        // Load subjects for student's grade
        const { data: subs, error } = await db
            .from("subjects")
            .select("*")
            .eq("grade", p.grade)
            .order("name");

        if (error) {
            notice($("#subjectGrid"), error.message, "error");
            return;
        }

        // Display subjects
        $("#subjectGrid").innerHTML = (subs || []).map(s => `
            <article class="subject card">
                <span class="eyebrow">GRADE ${p.grade}</span>

                <h3>${esc(s.name)}</h3>

                <p class="muted">
                    Practice questions and explanations
                </p>

                <button
                    class="btn small"
                    data-subject="${esc(String(s.id))}"
                    data-name="${esc(s.name)}">
                    Start practice
                </button>
            </article>
        `).join("") || `
            <p>No subjects configured. Ask admin to run the SQL setup.</p>
        `;

        // Open selected subject
        $("#subjectGrid").addEventListener("click", e => {
            const b = e.target.closest("[data-subject]");

            if (!b) return;

            location.href =
                `./quiz.html?subject=${encodeURIComponent(b.dataset.subject)}&name=${encodeURIComponent(b.dataset.name)}`;
        });

        // Load recent quiz attempts
        const { data: attempts, error: attemptsError } = await db
            .from("quiz_attempts")
            .select("id,score,total,created_at,subject_id")
            .eq("student_id", p.id)
            .order("created_at", { ascending: false })
            .limit(10);

        if (attemptsError) {
            $("#attempts").textContent =
                "Could not load recent quiz attempts.";
            console.error(attemptsError);
            return;
        }

        // Display attempts
        $("#attempts").innerHTML = (attempts || []).map(a => `
            <p>
                ${new Date(a.created_at).toLocaleString()}
                · ${a.score}/${a.total}
                (${Math.round(100 * a.score / Math.max(a.total, 1))}%)
            </p>
        `).join("") || "No attempts yet.";

    } catch (error) {
        console.error("Student dashboard error:", error);

        if ($("#subjectGrid")) {
            notice(
                $("#subjectGrid"),
                error.message || "Something went wrong loading your dashboard.",
                "error"
            );
        }
    }
})();
