import { jsPDF } from "jspdf";
import type { ExportScope, StudyMaterial } from "../types/study";

export interface PdfExportResult {
  fileName: string;
  pageCount: number;
  sizeBytes: number;
}

export interface PdfExportOptions {
  scope: ExportScope;
  includeAnswers?: boolean;
  goal?: string;
}

const OPTION_LETTERS = ["A", "B", "C", "D"];

/**
 * Normalizes characters outside WinAnsiEncoding (cp1252) while preserving
 * all German umlauts (ä, ö, ü, Ä, Ö, Ü) and Eszett (ß).
 */
function pdfSafe(input: string): string {
  return (input || "")
    .replace(/[„“”«»]/g, '"')
    .replace(/[‚‘’]/g, "'")
    .replace(/[—–]/g, "-")
    .replace(/…/g, "...")
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/•/g, "-")
    .replace(/·/g, "|")
    .replace(/×/g, "x")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}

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
  return cleaned || "lesewerk-study-pack";
}

export function exportStudyMaterialToPdf(
  material: StudyMaterial,
  options: PdfExportOptions
): PdfExportResult {
  const { scope, includeAnswers = true, goal } = options;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 44;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 54;

  let y = 52;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      doc.addPage();
      y = 54;
    }
  };

  const drawDivider = (gapBefore = 6, gapAfter = 10, color: [number, number, number] = [226, 232, 240]) => {
    y += gapBefore;
    ensureSpace(8);
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(0.75);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += gapAfter;
  };

  const writeWrapped = (
    text: string,
    opts: {
      fontSize?: number;
      fontStyle?: "normal" | "bold" | "italic";
      color?: [number, number, number];
      indent?: number;
      lineHeight?: number;
      spaceAfter?: number;
    } = {}
  ) => {
    const {
      fontSize = 10,
      fontStyle = "normal",
      color = [15, 23, 42],
      indent = 0,
      lineHeight = fontSize * 1.45,
      spaceAfter = 4,
    } = opts;

    const safe = pdfSafe(text).trim();
    if (!safe) return;

    doc.setFont("helvetica", fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);

    const lines = doc.splitTextToSize(safe, contentWidth - indent) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      doc.text(line, marginX + indent, y);
      y += lineHeight;
    }
    y += spaceAfter;
  };

  const drawSectionBanner = (kicker: string, titleDe: string, titleEn: string) => {
    ensureSpace(58);
    y += 6;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y - 12, contentWidth, 42, 4, 4, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(29, 78, 216);
    doc.text(pdfSafe(kicker.toUpperCase()), marginX + 12, y + 1);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(`${titleDe}  |  ${titleEn}`), marginX + 12, y + 19);

    y += 42;
  };

  // Document Cover Masthead
  doc.setFillColor(29, 78, 216);
  doc.rect(marginX, y - 12, contentWidth, 3, "F");

  const scopeLabelMap: Record<ExportScope, string> = {
    all: "COMPLETE BILINGUAL STUDY PACK",
    study: "BILINGUAL STUDY MATERIALS & Q&A",
    quiz: "BILINGUAL CONTENT QUIZ",
    exam: includeAnswers
      ? "BILINGUAL EXAM PAPER & MARKING SCHEME"
      : "BILINGUAL EXAM QUESTION PAPER",
  };

  y += 6;
  writeWrapped(`LESEWERK  |  ${scopeLabelMap[scope]}  |  CEFR ${material.cefrLevel}`, {
    fontSize: 8.5,
    fontStyle: "bold",
    color: [29, 78, 216],
    spaceAfter: 6,
  });

  writeWrapped(material.title, {
    fontSize: 18,
    fontStyle: "bold",
    color: [15, 23, 42],
    lineHeight: 23,
    spaceAfter: 6,
  });

  if (goal) {
    writeWrapped(`Exam / Study Focus: ${goal}`, {
      fontSize: 9.5,
      fontStyle: "italic",
      color: [71, 85, 105],
      spaceAfter: 6,
    });
  }

  if (material.summaryDe) {
    writeWrapped("DEUTSCH (Ueberblick):", {
      fontSize: 8.5,
      fontStyle: "bold",
      color: [29, 78, 216],
      spaceAfter: 2,
    });
    writeWrapped(material.summaryDe, {
      fontSize: 10,
      color: [30, 41, 59],
      spaceAfter: 5,
    });
  }

  if (material.summaryEn) {
    writeWrapped("ENGLISH (Overview):", {
      fontSize: 8.5,
      fontStyle: "bold",
      color: [71, 85, 105],
      spaceAfter: 2,
    });
    writeWrapped(material.summaryEn, {
      fontSize: 9.5,
      color: [71, 85, 105],
      spaceAfter: 6,
    });
  }

  drawDivider(4, 14);

  // 1. Study Sections + Q&A
  if (scope === "all" || scope === "study") {
    drawSectionBanner(
      "Section 01",
      "Lernmaterialien (Deutsch)",
      "Bilingual Study Materials (English)"
    );

    material.sections.forEach((sec, idx) => {
      ensureSpace(90);
      writeWrapped(`Section ${String(idx + 1).padStart(2, "0")}`, {
        fontSize: 9,
        fontStyle: "bold",
        color: [29, 78, 216],
        spaceAfter: 4,
      });

      writeWrapped("DEUTSCH", {
        fontSize: 8,
        fontStyle: "bold",
        color: [29, 78, 216],
        spaceAfter: 2,
      });
      writeWrapped(sec.germanText, {
        fontSize: 10.5,
        fontStyle: "bold",
        color: [15, 23, 42],
        spaceAfter: 4,
      });
      writeWrapped(`Erklaerung (DE): ${sec.germanExplanation}`, {
        fontSize: 9.5,
        color: [51, 65, 85],
        indent: 8,
        spaceAfter: 6,
      });

      writeWrapped("ENGLISH", {
        fontSize: 8,
        fontStyle: "bold",
        color: [100, 116, 139],
        spaceAfter: 2,
      });
      writeWrapped(sec.englishTranslation, {
        fontSize: 10,
        color: [51, 65, 85],
        spaceAfter: 4,
      });
      writeWrapped(`Explanation (EN): ${sec.englishExplanation}`, {
        fontSize: 9.5,
        color: [71, 85, 105],
        indent: 8,
        spaceAfter: 6,
      });

      if (sec.keyVocabulary && sec.keyVocabulary.length > 0) {
        writeWrapped("Key Vocabulary (Wortschatz):", {
          fontSize: 8.5,
          fontStyle: "bold",
          color: [15, 23, 42],
          spaceAfter: 3,
        });
        sec.keyVocabulary.forEach((v) => {
          writeWrapped(`- ${v.termDe} = ${v.termEn} (${v.note})`, {
            fontSize: 9,
            color: [51, 65, 85],
            indent: 10,
            spaceAfter: 2,
          });
        });
      }

      drawDivider(6, 12);
    });

    if (material.qaList.length > 0) {
      drawSectionBanner(
        "Section 02",
        "Verstaendnisfragen",
        "Comprehension Q&A"
      );

      material.qaList.forEach((qa, idx) => {
        ensureSpace(70);
        writeWrapped(`Q${idx + 1} (DE): ${qa.questionDe}`, {
          fontSize: 10,
          fontStyle: "bold",
          color: [15, 23, 42],
          spaceAfter: 2,
        });
        writeWrapped(`Q${idx + 1} (EN): ${qa.questionEn}`, {
          fontSize: 9.5,
          fontStyle: "italic",
          color: [71, 85, 105],
          spaceAfter: 4,
        });
        if (includeAnswers) {
          writeWrapped(`Antwort (DE): ${qa.answerDe}`, {
            fontSize: 9.5,
            color: [6, 95, 70],
            indent: 10,
            spaceAfter: 2,
          });
          writeWrapped(`Answer (EN): ${qa.answerEn}`, {
            fontSize: 9.5,
            color: [71, 85, 105],
            indent: 10,
            spaceAfter: 8,
          });
        } else {
          y += 12;
        }
      });
    }
  }

  // 2. Bilingual Quiz
  if ((scope === "all" || scope === "quiz") && material.quizList && material.quizList.length > 0) {
    if (scope === "all") {
      doc.addPage();
      y = 54;
    }
    drawSectionBanner(
      scope === "all" ? "Section 03" : "Quiz",
      "Wissenstest (Deutsch)",
      "Content Quiz (English)"
    );

    material.quizList.forEach((quiz, idx) => {
      ensureSpace(95);
      writeWrapped(`Quiz ${String(idx + 1).padStart(2, "0")} (DE): ${quiz.questionDe}`, {
        fontSize: 10,
        fontStyle: "bold",
        color: [15, 23, 42],
        spaceAfter: 2,
      });
      writeWrapped(`Quiz ${String(idx + 1).padStart(2, "0")} (EN): ${quiz.questionEn}`, {
        fontSize: 9.5,
        fontStyle: "italic",
        color: [71, 85, 105],
        spaceAfter: 5,
      });

      quiz.options.slice(0, 4).forEach((opt, optIdx) => {
        const letter = OPTION_LETTERS[optIdx] ?? String(optIdx + 1);
        const marker = includeAnswers && optIdx === quiz.correctIndex ? " [CORRECT]" : "";
        writeWrapped(`${letter}) ${opt.textDe}  --  ${opt.textEn}${marker}`, {
          fontSize: 9.5,
          fontStyle: includeAnswers && optIdx === quiz.correctIndex ? "bold" : "normal",
          color:
            includeAnswers && optIdx === quiz.correctIndex ? [6, 95, 70] : [51, 65, 85],
          indent: 12,
          spaceAfter: 2.5,
        });
      });

      if (includeAnswers) {
        writeWrapped(`Erklaerung (DE): ${quiz.explanationDe}`, {
          fontSize: 9,
          color: [51, 65, 85],
          indent: 12,
          spaceAfter: 2,
        });
        writeWrapped(`Explanation (EN): ${quiz.explanationEn}`, {
          fontSize: 9,
          color: [100, 116, 139],
          indent: 12,
          spaceAfter: 8,
        });
      } else {
        y += 6;
      }
      drawDivider(2, 10, [241, 245, 249]);
    });
  }

  // 3. Bilingual Exam Question Paper
  if (
    (scope === "all" || scope === "exam") &&
    material.examPaper &&
    material.examPaper.parts.length > 0
  ) {
    if (scope === "all") {
      doc.addPage();
      y = 54;
    }
    const exam = material.examPaper;

    drawSectionBanner(
      scope === "all" ? "Section 04" : "Pruefungsbogen",
      exam.examTitleDe,
      exam.examTitleEn
    );

    writeWrapped(
      `CEFR ${material.cefrLevel}  |  Duration: ${exam.durationMinutes} min  |  Total Marks: ${exam.totalMarks}  |  ${exam.parts.length} Sections`,
      {
        fontSize: 9.5,
        fontStyle: "bold",
        color: [29, 78, 216],
        spaceAfter: 6,
      }
    );

    writeWrapped(`Hinweise (DE): ${exam.instructionsDe}`, {
      fontSize: 9.5,
      color: [30, 41, 59],
      spaceAfter: 3,
    });
    writeWrapped(`Instructions (EN): ${exam.instructionsEn}`, {
      fontSize: 9.5,
      color: [71, 85, 105],
      spaceAfter: 10,
    });

    if (!includeAnswers) {
      writeWrapped(
        "Name: ____________________________________    Date: ____________________",
        {
          fontSize: 9.5,
          color: [71, 85, 105],
          spaceAfter: 10,
        }
      );
    }

    drawDivider(2, 12);

    exam.parts.forEach((part, pIdx) => {
      ensureSpace(75);
      writeWrapped(
        `Teil ${pIdx + 1}: ${part.partTitleDe}  |  Part ${pIdx + 1}: ${part.partTitleEn}  (${part.marks} Marks)`,
        {
          fontSize: 11.5,
          fontStyle: "bold",
          color: [15, 23, 42],
          spaceAfter: 3,
        }
      );
      writeWrapped(`DE: ${part.instructionsDe}`, {
        fontSize: 9.5,
        color: [51, 65, 85],
        spaceAfter: 2,
      });
      writeWrapped(`EN: ${part.instructionsEn}`, {
        fontSize: 9.5,
        fontStyle: "italic",
        color: [100, 116, 139],
        spaceAfter: 8,
      });

      part.questions.forEach((q, qIdx) => {
        ensureSpace(75);
        writeWrapped(`Q${pIdx + 1}.${qIdx + 1}  (${q.marks} ${q.marks === 1 ? "mark" : "marks"})`, {
          fontSize: 9,
          fontStyle: "bold",
          color: [29, 78, 216],
          spaceAfter: 2,
        });
        writeWrapped(`DE: ${q.promptDe}`, {
          fontSize: 10,
          fontStyle: "bold",
          color: [15, 23, 42],
          indent: 8,
          spaceAfter: 2,
        });
        writeWrapped(`EN: ${q.promptEn}`, {
          fontSize: 9.5,
          color: [71, 85, 105],
          indent: 8,
          spaceAfter: 5,
        });

        if (includeAnswers) {
          writeWrapped(`Musterloesung (DE): ${q.modelAnswerDe}`, {
            fontSize: 9,
            color: [6, 95, 70],
            indent: 14,
            spaceAfter: 2,
          });
          writeWrapped(`Model Answer (EN): ${q.modelAnswerEn}`, {
            fontSize: 9,
            color: [71, 85, 105],
            indent: 14,
            spaceAfter: 8,
          });
        } else {
          // Print clean answer writing lines for blank exam paper downloads
          const lineCount = q.questionType === "written_response" ? 5 : 2;
          for (let l = 0; l < lineCount; l++) {
            ensureSpace(20);
            y += 14;
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.5);
            doc.line(marginX + 10, y, pageWidth - marginX, y);
          }
          y += 10;
        }
      });

      drawDivider(4, 12);
    });
  }

  // Add subtle running headers & page numbers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfSafe(`Lesewerk Bilingual Study Agent  |  CEFR ${material.cefrLevel}`),
      marginX,
      pageHeight - 22
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 22,
      { align: "right" }
    );
  }

  const scopeSuffix =
    scope === "all"
      ? "complete-pack"
      : scope === "exam"
      ? includeAnswers
        ? "exam-with-key"
        : "exam-paper"
      : scope;
  const fileName = `${slugifyFilename(material.title)}-${scopeSuffix}.pdf`;

  const blob = doc.output("blob");
  doc.save(fileName);

  return {
    fileName,
    pageCount: totalPages,
    sizeBytes: blob.size,
  };
}
