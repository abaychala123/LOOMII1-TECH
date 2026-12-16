
document.addEventListener("DOMContentLoaded", async () => {
    const $ = (selector) => document.querySelector(selector);

    const setText = (selector, value) => {
        const element = $(selector);
        if (element) element.textContent = value;
    };

    const escapeHTML = (value) =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    const showUploadMessage = (message, type = "info") => {
        const element = $("#uploadStatus");
        if (!element) return;
        element.textContent = message;
        element.style.color =
            type === "error" ? "#dc3545" :
            type === "success" ? "#16a36a" : "#64748b";
    };

    try {
        // 1. Check Supabase
        if (typeof db === "undefined") {
            throw new Error("Supabase is not initialized. Check config.js.");
        }

        // 2. Check admin permission
        if (typeof requireRole !== "function") {
            throw new Error("Admin authentication function was not found.");
        }

        const admin = await requireRole(["admin"]);
        if (!admin) return;

        // 3. Load admin profile
        if (typeof setupProfileWidget === "function") {
            await setupProfileWidget(admin);
        }

        // 4. Database helpers
        let allStudents = [];

        // =========================================
        // LOAD SUBJECTS
        // =========================================

        async function loadSubjects() {
            const grade = Number($("#grade")?.value || 9);
            const subjectSelect = $("#subject");

            if (!subjectSelect) return;

            subjectSelect.innerHTML =
                '<option value="">Loading subjects...</option>';

            const { data, error } = await db
                .from("subjects")
                .select("id, name, grade")
                .eq("grade", grade)
                .order("name");

            if (error) {
                console.error("Subject loading error:", error);
                subjectSelect.innerHTML =
                    '<option value="">Could not load subjects</option>';

                showUploadMessage(
                    "Subject error: " + error.message,
                    "error"
                );
                return;
            }

            if (!data || data.length === 0) {
                subjectSelect.innerHTML =
                    '<option value="">No subjects found for this grade</option>';
                return;
            }

            subjectSelect.innerHTML =
                '<option value="">Select a subject</option>' +
                data.map(subject => `
                    <option value="${escapeHTML(subject.id)}">
                        ${escapeHTML(subject.name)}
                    </option>
                `).join("");
        }

        $("#grade")?.addEventListener("change", loadSubjects);

        // =========================================
        // LOAD DASHBOARD STATISTICS
        // =========================================

        async function loadStatistics() {
            const [
                studentsResult,
                questionsResult,
                hiddenResult
            ] = await Promise.all([
                db.from("profiles")
                    .select("id", { count: "exact", head: true })
                    .eq("role", "student"),

                db.from("questions")
                    .select("id", { count: "exact", head: true }),

                db.from("profiles")
                    .select("id", { count: "exact", head: true })
                    .eq("role", "student")
                    .eq("account_status", "suspended")
            ]);

            if (studentsResult.error) {
                console.error(studentsResult.error);
            } else {
                setText("#totalStudents", studentsResult.count ?? 0);
            }

            if (questionsResult.error) {
                console.error(questionsResult.error);
            } else {
                setText("#totalQuestions", questionsResult.count ?? 0);
            }

            if (hiddenResult.error) {
                console.error(hiddenResult.error);
            } else {
                setText("#hiddenStudentCount", hiddenResult.count ?? 0);
                setText(
                    "#hiddenStudentLabel",
                    `${hiddenResult.count ?? 0} hidden`
                );
            }
        }

        // =========================================
        // LOAD STUDENTS
        // =========================================

        async function loadStudents() {
            const container = $("#students");

            if (!container) return;

            container.textContent = "Loading students...";

            const { data, error } = await db
                .from("profiles")
                .select("id, full_name, email, phone, grade, account_status, created_at")
                .eq("role", "student")
                .order("created_at", { ascending: false });

            if (error) {
                console.error("Student loading error:", error);
                container.textContent = "Could not load students: " + error.message;
                return;
            }

            allStudents = data || [];
            renderStudents();
        }

        function renderStudents() {
            const container = $("#students");
            if (!container) return;

            const search =
                ($("#studentSearch")?.value || "").toLowerCase().trim();

            const grade =
                $("#studentGradeFilter")?.value || "";

            const activeStudents = allStudents.filter(student =>
                student.account_status !== "suspended"
            );

            const filtered = activeStudents.filter(student => {
                const matchesSearch =
                    (student.full_name || "").toLowerCase().includes(search) ||
                    (student.email || "").toLowerCase().includes(search);

                const matchesGrade =
                    !grade || String(student.grade) === grade;

                return matchesSearch && matchesGrade;
            });

            if (filtered.length === 0) {
                container.innerHTML =
                    '<div class="empty-message">No active students found.</div>';
                return;
            }

            container.innerHTML = filtered.map(student => `
                <article class="student-item">
                    <strong>${escapeHTML(student.full_name || "Unnamed student")}</strong>

                    <p>
                        Email: ${escapeHTML(student.email || "Not provided")}<br>
                        Phone: ${escapeHTML(student.phone || "Not provided")}<br>
                        Grade: ${escapeHTML(student.grade || "-")}<br>
                        Status:
                        <span class="status approved">
                            ${escapeHTML(student.account_status || "unknown")}
                        </span>
                    </p>

                    <button
                        type="button"
                        class="admin-btn reject-btn"
                        data-suspend="${escapeHTML(student.id)}">
                        Suspend
                    </button>
                </article>
            `).join("");

            container.querySelectorAll("[data-suspend]").forEach(button => {
                button.addEventListener("click", async () => {
                    const id = button.dataset.suspend;

                    if (!confirm("Suspend this student account?")) return;

                    await updateStudentStatus(id, "suspended");
                });
            });
        }

        // =========================================
        // LOAD HIDDEN STUDENTS
        // Suspended accounts appear here.
        // =========================================

        function renderHiddenStudents() {
            const container = $("#hiddenStudents");
            if (!container) return;

            const hidden = allStudents.filter(student =>
                student.account_status === "suspended"
            );

            if (hidden.length === 0) {
                container.innerHTML =
                    '<div class="empty-message">There are no suspended students.</div>';
                return;
            }

            container.innerHTML = hidden.map(student => `
                <article class="student-item">
                    <strong>${escapeHTML(student.full_name || "Unnamed student")}</strong>

                    <p>
                        Email: ${escapeHTML(student.email || "")}<br>
                        Grade: ${escapeHTML(student.grade || "-")}<br>
                        Status: Suspended
                    </p>

                    <button
                        type="button"
                        class="admin-btn restore-btn"
                        data-restore="${escapeHTML(student.id)}">
                        Restore Student
                    </button>
                </article>
            `).join("");

            container.querySelectorAll("[data-restore]").forEach(button => {
                button.addEventListener("click", async () => {
                    const id = button.dataset.restore;

                    if (!confirm("Restore this student account?")) return;

                    await updateStudentStatus(id, "approved");
                });
            });
        }

        async function updateStudentStatus(studentId, status) {
            const { error } = await db
                .from("profiles")
                .update({ account_status: status })
                .eq("id", studentId)
                .eq("role", "student");

            if (error) {
                alert("Could not update account: " + error.message);
                return;
            }

            alert(
                status === "suspended"
                    ? "Student suspended successfully."
                    : "Student restored successfully."
            );

            await loadStudents();
            await loadStatistics();
            renderHiddenStudents();
        }

        // =========================================
        // STUDENT SEARCH AND GRADE FILTER
        // =========================================

        $("#studentSearch")?.addEventListener("input", renderStudents);
        $("#studentGradeFilter")?.addEventListener("change", renderStudents);

        // =========================================
        // QUESTION STATISTICS
        // =========================================

        async function loadQuestionStatistics() {
            const container = $("#questionCounts");
            if (!container) return;

            container.textContent = "Loading question statistics...";

            const { data: subjects, error: subjectError } = await db
                .from("subjects")
                .select("id, name, grade")
                .order("grade")
                .order("name");

            if (subjectError) {
                container.textContent = subjectError.message;
                return;
            }

            const { data: questions, error: questionError } = await db
                .from("questions")
                .select("subject_id");

            if (questionError) {
                container.textContent = questionError.message;
                return;
            }

            const counts = {};

            (questions || []).forEach(question => {
                counts[question.subject_id] =
                    (counts[question.subject_id] || 0) + 1;
            });

            if (!subjects || subjects.length === 0) {
                container.innerHTML =
                    '<div class="empty-message">No subjects found.</div>';
                return;
            }

            container.innerHTML = `
                <div class="table-responsive">
                    <table>
                        <thead>
                            <tr>
                                <th>Grade</th>
                                <th>Subject</th>
                                <th>Questions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${subjects.map(subject => `
                                <tr>
                                    <td>Grade ${escapeHTML(subject.grade)}</td>
                                    <td>${escapeHTML(subject.name)}</td>
                                    <td>${counts[subject.id] || 0}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            `;
        }

        // =========================================
        // CSV QUESTION UPLOAD
        // =========================================

        function parseCSV(text) {
            const rows = [];
            let row = [];
            let value = "";
            let quoted = false;

            for (let i = 0; i < text.length; i++) {
                const char = text[i];
                const next = text[i + 1];

                if (char === '"' && quoted && next === '"') {
                    value += '"';
                    i++;
                } else if (char === '"') {
                    quoted = !quoted;
                } else if (char === "," && !quoted) {
                    row.push(value);
                    value = "";
                } else if ((char === "\n" || char === "\r") && !quoted) {
                    if (char === "\r" && next === "\n") i++;

                    row.push(value);

                    if (row.some(cell => cell.trim() !== "")) {
                        rows.push(row);
                    }

                    row = [];
                    value = "";
                } else {
                    value += char;
                }
            }

            row.push(value);

            if (row.some(cell => cell.trim() !== "")) {
                rows.push(row);
            }

            return rows;
        }

        async function uploadQuestions() {
            const file = $("#csvFile")?.files?.[0];
            const subjectId = $("#subject")?.value;

            if (!file) {
                showUploadMessage("Please choose a CSV file.", "error");
                return;
            }

            if (!subjectId) {
                showUploadMessage("Please select a subject.", "error");
                return;
            }

            const button = $("#uploadBtn");
            button.disabled = true;
            button.textContent = "Uploading...";

            try {
                const csvText = await file.text();
                const rows = parseCSV(csvText);

                if (rows.length < 2) {
                    throw new Error("The CSV file has no question rows.");
                }

                const headers = rows[0].map(h =>
                    h.trim().replace(/^\uFEFF/, "").toLowerCase()
                );

                const required = [
                    "question",
                    "option_a",
                    "option_b",
                    "option_c",
                    "option_d",
                    "correct_index",
                    "explanation"
                ];

                const missing = required.filter(h => !headers.includes(h));

                if (missing.length) {
                    throw new Error(
                        "Missing CSV columns: " + missing.join(", ")
                    );
                }

                const column = name => headers.indexOf(name);

                const records = rows.slice(1)
                    .filter(row => row.some(cell => cell.trim() !== ""))
                    .map((row, index) => {
                        const correctIndex = Number(
                            row[column("correct_index")]?.trim()
                        );

                        if (![0, 1, 2, 3].includes(correctIndex)) {
                            throw new Error(
                                `Invalid correct_index in CSV row ${index + 2}. Use 0, 1, 2, or 3.`
                            );
                        }

                        return {
                            subject_id: subjectId,
                            question_text: row[column("question")]?.trim(),
                            option_a: row[column("option_a")]?.trim(),
                            option_b: row[column("option_b")]?.trim(),
                            option_c: row[column("option_c")]?.trim(),
                            option_d: row[column("option_d")]?.trim(),
                            correct_option: "ABCD"[correctIndex],
                            explanation: row[column("explanation")]?.trim()
                        };
                    });

                if (records.some(record => !record.question_text)) {
                    throw new Error("A question is empty. Check your CSV file.");
                }

                const { error } = await db
                    .from("questions")
                    .insert(records);

                if (error) throw error;

                showUploadMessage(
                    `Successfully uploaded ${records.length} questions.`,
                    "success"
                );

                $("#csvFile").value = "";

                await loadStatistics();
                await loadQuestionStatistics();

            } catch (error) {
                console.error("Question upload error:", error);
                showUploadMessage(error.message, "error");
            } finally {
                button.disabled = false;
                button.textContent = "⬆ Upload Questions";
            }
        }

        $("#uploadBtn")?.addEventListener("click", uploadQuestions);

        // =========================================
        // INITIALIZE ADMIN DASHBOARD
        // =========================================

        await loadSubjects();
        await loadStatistics();
        await loadStudents();
        renderHiddenStudents();
        await loadQuestionStatistics();

        console.log("LOOMII TECH admin dashboard loaded.");

    } catch (error) {
        console.error("Admin dashboard error:", error);

        showUploadMessage(
            error.message || "Unable to load admin dashboard.",
            "error"
        );
    }
});
