import PptxGenJS from "pptxgenjs";
import type { ExportScope, PresentationDeck, StudyMaterial } from "../types/study";

export interface PptxExportResult {
  fileName: string;
  slideCount: number;
  sizeBytes: number;
}

export interface PptxExportOptions {
  scope: ExportScope;
  includeAnswers?: boolean;
  deck?: PresentationDeck;
  goal?: string;
}

const COLORS = {
  canvas: "F7F8FA",
  white: "FFFFFF",
  ink: "0F172A",
  body: "334155",
  muted: "64748B",
  border: "E2E8F0",
  cobalt: "1D4ED8",
  cobaltSoft: "EFF6FF",
  emerald: "059669",
  emeraldSoft: "ECFDF5",
};

const OPTION_LETTERS = ["A", "B", "C", "D"];

function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || "lesewerk-study-deck";
}

function truncateText(text: string, maxLen: number): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

export async function exportStudyMaterialToPptx(
  material: StudyMaterial,
  options: PptxExportOptions
): Promise<PptxExportResult> {
  const { scope, includeAnswers = true, deck, goal } = options;

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
  pptx.author = "Lesewerk Trilingual Study Agent";
  pptx.subject = `CEFR ${material.cefrLevel} German-English-Malayalam Study Pack`;
  pptx.title = material.title;

  let slideCount = 0;

  const addSlideChrome = (
    slide: PptxGenJS.Slide,
    kicker: string,
    titleDe: string,
    titleEn: string
  ) => {
    slideCount += 1;
    slide.background = { color: COLORS.canvas };

    // Subtle top accent bar
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.08,
      fill: { color: COLORS.cobalt },
    });

    // Kicker & slide counter
    slide.addText(kicker.toUpperCase(), {
      x: 0.6,
      y: 0.28,
      w: 9.0,
      h: 0.28,
      fontFace: "Arial",
      fontSize: 9.5,
      bold: true,
      color: COLORS.cobalt,
    });

    slide.addText(`CEFR ${material.cefrLevel}  ·  Slide ${slideCount}`, {
      x: 9.8,
      y: 0.28,
      w: 2.93,
      h: 0.28,
      fontFace: "Arial",
      fontSize: 9.5,
      color: COLORS.muted,
      align: "right",
    });

    // Bilingual slide title
    slide.addText(truncateText(titleDe, 90), {
      x: 0.6,
      y: 0.58,
      w: 12.13,
      h: 0.45,
      fontFace: "Georgia",
      fontSize: 21,
      bold: true,
      color: COLORS.ink,
    });

    slide.addText(truncateText(titleEn, 110), {
      x: 0.6,
      y: 1.04,
      w: 12.13,
      h: 0.34,
      fontFace: "Arial",
      fontSize: 13,
      color: COLORS.muted,
    });

    // Hairline divider
    slide.addShape("line", {
      x: 0.6,
      y: 1.44,
      w: 12.13,
      h: 0,
      line: { color: COLORS.border, width: 1 },
    });

    // Footer
    slide.addText("Lesewerk · German · English · Malayalam Study Agent", {
      x: 0.6,
      y: 7.05,
      w: 9.0,
      h: 0.25,
      fontFace: "Arial",
      fontSize: 8.5,
      color: COLORS.muted,
    });
  };

  // --- Cover Slide ---
  const cover = pptx.addSlide();
  slideCount += 1;
  cover.background = { color: COLORS.white };
  cover.addShape("rect", {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.14,
    fill: { color: COLORS.cobalt },
  });

  const scopeBadgeMap: Record<ExportScope, string> = {
    all: "COMPLETE BILINGUAL STUDY DECK",
    study: "BILINGUAL STUDY MATERIALS & Q&A",
    quiz: "BILINGUAL CONTENT QUIZ DECK",
    exam: "BILINGUAL EXAM QUESTION PAPER DECK",
  };

  cover.addText(`LESEWERK  ·  ${scopeBadgeMap[scope]}  ·  CEFR ${material.cefrLevel}`, {
    x: 0.8,
    y: 1.05,
    w: 11.7,
    h: 0.35,
    fontFace: "Arial",
    fontSize: 11,
    bold: true,
    color: COLORS.cobalt,
  });

  cover.addText(truncateText(deck?.deckTitleDe || material.title, 100), {
    x: 0.8,
    y: 1.55,
    w: 11.7,
    h: 1.25,
    fontFace: "Georgia",
    fontSize: 32,
    bold: true,
    color: COLORS.ink,
    valign: "top",
  });

  cover.addText(
    truncateText(deck?.deckTitleEn || material.summaryEn || "German–English Educational Study Pack", 140),
    {
      x: 0.8,
      y: 2.95,
      w: 11.7,
      h: 0.7,
      fontFace: "Arial",
      fontSize: 17,
      color: COLORS.body,
      valign: "top",
    }
  );

  // Paired DE + EN Overview Box on Cover
  cover.addShape("rect", {
    x: 0.8,
    y: 3.95,
    w: 5.65,
    h: 2.05,
    fill: { color: COLORS.cobaltSoft },
    line: { color: "BFDBFE", width: 1 },
  });
  cover.addText("DEUTSCH", {
    x: 1.05,
    y: 4.12,
    w: 5.15,
    h: 0.25,
    fontFace: "Arial",
    fontSize: 9.5,
    bold: true,
    color: COLORS.cobalt,
  });
  cover.addText(
    truncateText(deck?.subtitleDe || material.summaryDe || material.title, 260),
    {
      x: 1.05,
      y: 4.42,
      w: 5.15,
      h: 1.4,
      fontFace: "Arial",
      fontSize: 12.5,
      color: COLORS.ink,
      valign: "top",
    }
  );

  cover.addShape("rect", {
    x: 6.85,
    y: 3.95,
    w: 5.68,
    h: 2.05,
    fill: { color: COLORS.canvas },
    line: { color: COLORS.border, width: 1 },
  });
  cover.addText("ENGLISH", {
    x: 7.1,
    y: 4.12,
    w: 5.18,
    h: 0.25,
    fontFace: "Arial",
    fontSize: 9.5,
    bold: true,
    color: COLORS.muted,
  });
  cover.addText(
    truncateText(
      deck?.subtitleEn || material.summaryEn || "Structured bilingual study materials and assessments.",
      260
    ),
    {
      x: 7.1,
      y: 4.42,
      w: 5.18,
      h: 1.4,
      fontFace: "Arial",
      fontSize: 12.5,
      color: COLORS.body,
      valign: "top",
    }
  );

  const metaParts = [
    `${material.sections.length} Study Sections`,
    `${material.qaList.length} Q&A`,
    material.quizList?.length ? `${material.quizList.length} Quiz Questions` : null,
    material.examPaper ? `${material.examPaper.totalMarks}-Mark Exam Paper` : null,
    goal ? `Focus: ${truncateText(goal, 55)}` : null,
  ].filter(Boolean);

  cover.addText(metaParts.join("   ·   "), {
    x: 0.8,
    y: 6.45,
    w: 11.7,
    h: 0.35,
    fontFace: "Arial",
    fontSize: 10.5,
    color: COLORS.muted,
  });

  // --- AI-Authored Bilingual Presentation Slides (when scope is 'all' or 'study') ---
  if (scope === "all" || scope === "study") {
    if (deck && deck.slides && deck.slides.length > 0) {
      deck.slides.forEach((s, idx) => {
        const slide = pptx.addSlide();
        addSlideChrome(
          slide,
          `Slide ${String(idx + 1).padStart(2, "0")} · ${s.category || "Study"}`,
          s.titleDe,
          s.titleEn
        );

        // Left Column: Deutsch
        slide.addShape("rect", {
          x: 0.6,
          y: 1.65,
          w: 5.9,
          h: 4.05,
          fill: { color: COLORS.white },
          line: { color: COLORS.border, width: 1 },
        });
        slide.addText("DEUTSCH", {
          x: 0.85,
          y: 1.82,
          w: 5.4,
          h: 0.25,
          fontFace: "Arial",
          fontSize: 9.5,
          bold: true,
          color: COLORS.cobalt,
        });
        slide.addText(
          (s.bulletsDe || []).slice(0, 5).map((b) => ({
            text: truncateText(b, 145),
            options: { bullet: true, breakLine: true, paraSpaceAfter: 9 },
          })),
          {
            x: 0.85,
            y: 2.15,
            w: 5.4,
            h: 3.35,
            fontFace: "Arial",
            fontSize: 13.5,
            color: COLORS.ink,
            valign: "top",
          }
        );

        // Right Column: English
        slide.addShape("rect", {
          x: 6.83,
          y: 1.65,
          w: 5.9,
          h: 4.05,
          fill: { color: COLORS.white },
          line: { color: COLORS.border, width: 1 },
        });
        slide.addText("ENGLISH", {
          x: 7.08,
          y: 1.82,
          w: 5.4,
          h: 0.25,
          fontFace: "Arial",
          fontSize: 9.5,
          bold: true,
          color: COLORS.muted,
        });
        slide.addText(
          (s.bulletsEn || []).slice(0, 5).map((b) => ({
            text: truncateText(b, 145),
            options: { bullet: true, breakLine: true, paraSpaceAfter: 9 },
          })),
          {
            x: 7.08,
            y: 2.15,
            w: 5.4,
            h: 3.35,
            fontFace: "Arial",
            fontSize: 13.5,
            color: COLORS.body,
            valign: "top",
          }
        );

        // Bottom Paired Takeaway Banner
        slide.addShape("rect", {
          x: 0.6,
          y: 5.82,
          w: 12.13,
          h: 1.08,
          fill: { color: COLORS.cobaltSoft },
          line: { color: "BFDBFE", width: 1 },
        });
        slide.addText(`Merksatz (DE): ${truncateText(s.takeawayDe, 130)}`, {
          x: 0.85,
          y: 5.89,
          w: 11.63,
          h: 0.3,
          fontFace: "Arial",
          fontSize: 10.5,
          bold: true,
          color: COLORS.ink,
        });
        slide.addText(`Key Takeaway (EN): ${truncateText(s.takeawayEn, 130)}`, {
          x: 0.85,
          y: 6.21,
          w: 11.63,
          h: 0.3,
          fontFace: "Arial",
          fontSize: 10,
          color: COLORS.body,
        });
        if (s.takeawayMl) {
          slide.addText(`മലയാളം (ML): ${truncateText(s.takeawayMl, 130)}`, {
            x: 0.85,
            y: 6.53,
            w: 11.63,
            h: 0.3,
            fontFace: "Arial",
            fontSize: 9.5,
            color: COLORS.cobalt,
          });
        }

        const noteLines = [
          s.speakerNotes,
          s.titleMl ? `Malayalam Title: ${s.titleMl}` : null,
          s.bulletsMl && s.bulletsMl.length > 0
            ? `Malayalam Points:\n- ${s.bulletsMl.join("\n- ")}`
            : null,
        ].filter(Boolean);
        if (noteLines.length > 0) {
          slide.addNotes(noteLines.join("\n\n"));
        }
      });
    } else {
      // Fallback: Direct bilingual study slides from extracted sections
      material.sections.forEach((sec, idx) => {
        const slide = pptx.addSlide();
        addSlideChrome(
          slide,
          `Study Section ${String(idx + 1).padStart(2, "0")}`,
          `Abschnitt ${idx + 1} — Deutsch`,
          `Section ${idx + 1} — English Translation & Notes`
        );

        slide.addShape("rect", {
          x: 0.6,
          y: 1.65,
          w: 5.9,
          h: 5.15,
          fill: { color: COLORS.white },
          line: { color: COLORS.border, width: 1 },
        });
        slide.addText("DEUTSCH", {
          x: 0.85,
          y: 1.82,
          w: 5.4,
          h: 0.25,
          fontFace: "Arial",
          fontSize: 9.5,
          bold: true,
          color: COLORS.cobalt,
        });
        slide.addText(truncateText(sec.germanText, 420), {
          x: 0.85,
          y: 2.15,
          w: 5.4,
          h: 2.6,
          fontFace: "Georgia",
          fontSize: 13.5,
          color: COLORS.ink,
          valign: "top",
        });
        slide.addText(`Erklärung: ${truncateText(sec.germanExplanation, 280)}`, {
          x: 0.85,
          y: 4.85,
          w: 5.4,
          h: 1.75,
          fontFace: "Arial",
          fontSize: 11,
          color: COLORS.body,
          valign: "top",
        });

        slide.addShape("rect", {
          x: 6.83,
          y: 1.65,
          w: 5.9,
          h: 5.15,
          fill: { color: COLORS.white },
          line: { color: COLORS.border, width: 1 },
        });
        slide.addText("ENGLISH", {
          x: 7.08,
          y: 1.82,
          w: 5.4,
          h: 0.25,
          fontFace: "Arial",
          fontSize: 9.5,
          bold: true,
          color: COLORS.muted,
        });
        slide.addText(truncateText(sec.englishTranslation, 420), {
          x: 7.08,
          y: 2.15,
          w: 5.4,
          h: 2.6,
          fontFace: "Arial",
          fontSize: 13,
          color: COLORS.body,
          valign: "top",
        });
        slide.addText(`Explanation: ${truncateText(sec.englishExplanation, 280)}`, {
          x: 7.08,
          y: 4.85,
          w: 5.4,
          h: 1.75,
          fontFace: "Arial",
          fontSize: 11,
          color: COLORS.muted,
          valign: "top",
        });

        if (sec.malayalamTranslation || sec.malayalamExplanation) {
          slide.addNotes(
            [
              sec.malayalamTranslation ? `മലയാളം (ML): ${sec.malayalamTranslation}` : null,
              sec.malayalamExplanation ? `വിശദീകരണം (ML): ${sec.malayalamExplanation}` : null,
            ]
              .filter(Boolean)
              .join("\n\n")
          );
        }
      });
    }
  }

  // --- Bilingual Quiz Slides ---
  if ((scope === "all" || scope === "quiz") && material.quizList && material.quizList.length > 0) {
    material.quizList.forEach((quiz, idx) => {
      const slide = pptx.addSlide();
      addSlideChrome(
        slide,
        `Content Quiz · Question ${idx + 1} of ${material.quizList!.length}`,
        quiz.questionDe,
        quiz.questionEn
      );

      quiz.options.slice(0, 4).forEach((opt, optIdx) => {
        const col = optIdx % 2;
        const row = Math.floor(optIdx / 2);
        const boxX = col === 0 ? 0.6 : 6.83;
        const boxY = row === 0 ? 1.75 : 3.4;
        const isCorrect = includeAnswers && optIdx === quiz.correctIndex;

        slide.addShape("rect", {
          x: boxX,
          y: boxY,
          w: 5.9,
          h: 1.42,
          fill: { color: isCorrect ? COLORS.emeraldSoft : COLORS.white },
          line: { color: isCorrect ? COLORS.emerald : COLORS.border, width: isCorrect ? 1.5 : 1 },
        });

        slide.addText(
          `${OPTION_LETTERS[optIdx] ?? optIdx + 1})  ${truncateText(opt.textDe, 95)}${
            isCorrect ? "  ✓" : ""
          }`,
          {
            x: boxX + 0.22,
            y: boxY + 0.16,
            w: 5.46,
            h: 0.56,
            fontFace: "Arial",
            fontSize: 13,
            bold: true,
            color: isCorrect ? "065F46" : COLORS.ink,
            valign: "top",
          }
        );

        slide.addText(truncateText(opt.textEn, 105), {
          x: boxX + 0.22,
          y: boxY + 0.76,
          w: 5.46,
          h: 0.52,
          fontFace: "Arial",
          fontSize: 11.5,
          color: isCorrect ? "047857" : COLORS.muted,
          valign: "top",
        });
      });

      if (includeAnswers) {
        slide.addShape("rect", {
          x: 0.6,
          y: 5.15,
          w: 12.13,
          h: 1.65,
          fill: { color: COLORS.emeraldSoft },
          line: { color: "6EE7B7", width: 1 },
        });
        slide.addText(`Erklärung (DE): ${truncateText(quiz.explanationDe, 210)}`, {
          x: 0.85,
          y: 5.28,
          w: 11.63,
          h: 0.65,
          fontFace: "Arial",
          fontSize: 11.5,
          bold: true,
          color: "065F46",
          valign: "top",
        });
        slide.addText(`Explanation (EN): ${truncateText(quiz.explanationEn, 210)}`, {
          x: 0.85,
          y: 6.0,
          w: 11.63,
          h: 0.65,
          fontFace: "Arial",
          fontSize: 11,
          color: COLORS.body,
          valign: "top",
        });
      }

      slide.addNotes(
        [
          `Correct Option: ${OPTION_LETTERS[quiz.correctIndex] ?? quiz.correctIndex + 1}`,
          `DE: ${quiz.explanationDe}`,
          `EN: ${quiz.explanationEn}`,
          quiz.questionMl ? `ML Question: ${quiz.questionMl}` : null,
          quiz.explanationMl ? `ML Explanation: ${quiz.explanationMl}` : null,
        ]
          .filter(Boolean)
          .join("\n")
      );
    });
  }

  // --- Bilingual Exam Question Paper Slides ---
  if (
    (scope === "all" || scope === "exam") &&
    material.examPaper &&
    material.examPaper.parts.length > 0
  ) {
    const exam = material.examPaper;

    exam.parts.forEach((part, pIdx) => {
      const slide = pptx.addSlide();
      addSlideChrome(
        slide,
        `Exam Paper · Teil ${pIdx + 1} / Part ${pIdx + 1} · ${part.marks} Marks`,
        part.partTitleDe,
        part.partTitleEn
      );

      // Instructions strip
      slide.addText(
        `DE: ${truncateText(part.instructionsDe, 130)}   |   EN: ${truncateText(part.instructionsEn, 130)}`,
        {
          x: 0.6,
          y: 1.56,
          w: 12.13,
          h: 0.42,
          fontFace: "Arial",
          fontSize: 10.5,
          italic: true,
          color: COLORS.body,
        }
      );

      const qSlice = part.questions.slice(0, 4);
      const cardHeight = qSlice.length <= 2 ? 2.15 : 1.15;
      const cardGap = 0.14;

      qSlice.forEach((q, qIdx) => {
        const yPos = 2.08 + qIdx * (cardHeight + cardGap);
        slide.addShape("rect", {
          x: 0.6,
          y: yPos,
          w: 12.13,
          h: cardHeight,
          fill: { color: COLORS.white },
          line: { color: COLORS.border, width: 1 },
        });

        slide.addText(`Q${pIdx + 1}.${qIdx + 1} (${q.marks} pts) — DE: ${truncateText(q.promptDe, 145)}`, {
          x: 0.82,
          y: yPos + 0.1,
          w: 11.7,
          h: cardHeight * 0.46,
          fontFace: "Arial",
          fontSize: qSlice.length <= 2 ? 12.5 : 11,
          bold: true,
          color: COLORS.ink,
          valign: "top",
        });

        slide.addText(`EN: ${truncateText(q.promptEn, 155)}`, {
          x: 0.82,
          y: yPos + cardHeight * 0.52,
          w: 11.7,
          h: cardHeight * 0.42,
          fontFace: "Arial",
          fontSize: qSlice.length <= 2 ? 11.5 : 10,
          color: COLORS.muted,
          valign: "top",
        });
      });

      const notesText = part.questions
        .map(
          (q, qIdx) =>
            [
              `Q${pIdx + 1}.${qIdx + 1} Model Answer:`,
              `DE: ${q.modelAnswerDe}`,
              `EN: ${q.modelAnswerEn}`,
              q.promptMl ? `ML Question: ${q.promptMl}` : null,
              q.modelAnswerMl ? `ML Answer: ${q.modelAnswerMl}` : null,
            ]
              .filter(Boolean)
              .join("\n")
        )
        .join("\n\n");
      slide.addNotes(notesText);

      // Optional Marking Scheme slide immediately after each exam part
      if (includeAnswers) {
        const keySlide = pptx.addSlide();
        addSlideChrome(
          keySlide,
          `Marking Scheme · Teil ${pIdx + 1} / Part ${pIdx + 1}`,
          `Musterlösung: ${part.partTitleDe}`,
          `Model Answers: ${part.partTitleEn}`
        );

        qSlice.forEach((q, qIdx) => {
          const yPos = 1.65 + qIdx * (cardHeight + 0.16);
          keySlide.addShape("rect", {
            x: 0.6,
            y: yPos,
            w: 12.13,
            h: cardHeight,
            fill: { color: COLORS.emeraldSoft },
            line: { color: "A7F3D0", width: 1 },
          });

          keySlide.addText(
            `Q${pIdx + 1}.${qIdx + 1} (DE): ${truncateText(q.modelAnswerDe, 160)}`,
            {
              x: 0.82,
              y: yPos + 0.1,
              w: 11.7,
              h: cardHeight * 0.46,
              fontFace: "Arial",
              fontSize: qSlice.length <= 2 ? 12 : 10.5,
              bold: true,
              color: "065F46",
              valign: "top",
            }
          );

          keySlide.addText(`(EN): ${truncateText(q.modelAnswerEn, 165)}`, {
            x: 0.82,
            y: yPos + cardHeight * 0.52,
            w: 11.7,
            h: cardHeight * 0.42,
            fontFace: "Arial",
            fontSize: qSlice.length <= 2 ? 11 : 10,
            color: COLORS.body,
            valign: "top",
          });
        });
      }
    });
  }

  const scopeSuffix =
    scope === "all"
      ? "complete-deck"
      : scope === "exam"
      ? includeAnswers
        ? "exam-with-key"
        : "exam-paper"
      : scope;
  const fileName = `${slugifyFilename(material.title)}-${scopeSuffix}.pptx`;

  const output = (await pptx.write({ outputType: "blob" })) as Blob;
  const blobUrl = URL.createObjectURL(output);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

  return {
    fileName,
    slideCount,
    sizeBytes: output.size,
  };
}
