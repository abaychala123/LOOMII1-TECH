(async () => {
    const p = await requireApprovedStudent();

    if (!p) return;

    const subjectId = new URLSearchParams(location.search).get("subject");

    if (!subjectId) {
        return notice(
            $("#quizArea"),
            "Choose a subject from your dashboard.",
            "error"
        );
    }

    // Load subject
    const { data: subject, error: subjectError } = await db
        .from("subjects")
        .select("*")
        .eq("id", subjectId)
        .single();

    if (subjectError || !subject ||
        Number(subject.grade) !== Number(p.grade)) {
        return notice(
            $("#quizArea"),
            "This subject is not available for your grade.",
            "error"
        );
    }

    $("#quizTitle").textContent = subject.name;
    $("#quizMeta").textContent = `GRADE ${p.grade} · PRACTICE`;

    // Load random questions (the count comes from app_settings)
    const { data: qs, error } = await db.rpc(
        "get_practice_questions",
        {
            p_subject_id: subjectId
        }
    );

    if (error) {
        return notice($("#quizArea"), error.message, "error");
    }

    if (!qs || qs.length === 0) {
        return notice(
            $("#quizArea"),
            "No published questions are available for this subject yet.",
            "info"
        );
    }

    // Shuffle questions locally
    for (let i = qs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [qs[i], qs[j]] = [qs[j], qs[i]];
    }

    let answers = {};
    let idx = 0;
    // Timer length from app_settings (0 = no time limit, 20 if it cannot be read)
    const { data: setting, error: settingError } = await db
        .from("app_settings")
        .select("value")
        .eq("key", "practice_duration_minutes")
        .maybeSingle();

    if (settingError || !setting) {
        console.warn("Could not read practice_duration_minutes", settingError);
    }

    const minutes = Number(setting?.value ?? 20);
    const unlimited = minutes === 0;
    let seconds = (minutes || 20) * 60;
    let finished = false;
    let clock;

    // Display question
    const render = () => {
        const q = qs[idx];

        $("#quizArea").innerHTML = `
            <div class="qtop">
                <b>Question ${idx + 1} of ${qs.length}</b>
                <span>${esc(q.topic || "Practice")}</span>
            </div>

            <h2>${esc(q.question)}</h2>

            <div class="options">
                ${q.options.map((o, i) => `
                    <label class="option ${
                        answers[q.id] === i ? "selected" : ""
                    }">
                        <input
                            type="radio"
                            name="answer"
                            value="${i}"
                            ${answers[q.id] === i ? "checked" : ""}
                        >
                        <b>${"ABCD"[i]}.</b> ${esc(o)}
                    </label>
                `).join("")}
            </div>

            <div class="actions spread">
                <button class="btn ghost" id="prev"
                    ${idx === 0 ? "disabled" : ""}>
                    Previous
                </button>

                <span>
                    ${Object.keys(answers).length} answered
                </span>

                ${
                    idx === qs.length - 1
                    ? `<button class="btn" id="submit">Submit quiz</button>`
                    : `<button class="btn" id="next">Next</button>`
                }
            </div>
        `;

        $("#quizArea").querySelectorAll('input[name="answer"]')
            .forEach(input => {
                input.onchange = () => {
                    answers[q.id] = Number(input.value);
                    render();
                };
            });

        $("#prev")?.addEventListener("click", () => {
            if (idx > 0) {
                idx--;
                render();
            }
        });

        $("#next")?.addEventListener("click", () => {
            if (idx < qs.length - 1) {
                idx++;
                render();
            }
        });

        $("#submit")?.addEventListener("click", () => finish(false));
    };

    // Submit quiz
    const finish = async (auto = false) => {
        if (finished) return;

        if (!auto && !confirm("Submit your answers now?")) {
            return;
        }

        finished = true;
        clearInterval(clock);

        const completeAnswers = Object.fromEntries(
            qs.map(q => [
                q.id,
                answers[q.id] ?? -1
            ])
        );

        const { data, error } = await db.rpc(
            "submit_practice_answers",
            {
                p_subject_id: subjectId,
                p_answers: completeAnswers
            }
        );

        if (error) {
            finished = false;

            return notice(
                $("#quizArea"),
                error.message,
                "error"
            );
        }

        // Show result
        $("#quizArea").classList.add("hidden");
        $("#result").classList.remove("hidden");

        $("#result").innerHTML = `
            <h2>Quiz Result</h2>

            <h2>
                ${data.score} / ${data.total}
            </h2>

            <p class="price">
                ${Math.round(
                    100 * data.score / Math.max(data.total, 1)
                )}%
            </p>

            <h3>Answer Explanations</h3>

            ${data.review.map((r, i) => `
                <div class="review">
                    <b>
                        ${i + 1}. ${esc(r.question)}
                    </b>

                    <p class="${
                        r.is_correct ? "correct" : "wrong"
                    }">
                        ${r.is_correct ? "Correct" : "Incorrect"}
                        · Correct answer:
                        ${"ABCD"[r.correct_index]}.
                        ${esc(r.options[r.correct_index])}
                    </p>

                    <p>
                        ${esc(
                            r.explanation ||
                            "No explanation provided yet."
                        )}
                    </p>
                </div>
            `).join("")}

            <a class="btn" href="student.html">
                Back to dashboard
            </a>
        `;
    };

    const showTime = () => {
        if (unlimited) {
            $("#timer").textContent = "No time limit";
            return;
        }

        $("#timer").textContent =
            `${Math.floor(seconds / 60)}:${String(
                seconds % 60
            ).padStart(2, "0")}`;
    };

    // Start quiz
    render();
    showTime();

    if (unlimited) return;

    clock = setInterval(() => {
        seconds--;
        showTime();

        if (seconds <= 0) {
            finish(true);
        }
    }, 1000);

})();