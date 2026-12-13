import type { StudyMaterial } from "../types/study";

export interface SamplePassage {
  id: string;
  level: string;
  topic: string;
  title: string;
  text: string;
}

export const SAMPLE_PASSAGES: SamplePassage[] = [
  {
    id: "a2-cafe",
    level: "A2",
    topic: "Everyday Life",
    title: "Ein Morgen im Café in München",
    text: `Am Samstagmorgen trifft sich Clara mit ihrem Freund Lukas in einem kleinen Café in der Nähe vom Marienplatz. Draußen regnet es leicht, aber drinnen ist es warm und es riecht nach frischem Kaffee und Zimtschnecken.

Der Kellner kommt an ihren Tisch und fragt freundlich: „Guten Morgen! Was darf ich Ihnen bringen?“ Clara bestellt einen Cappuccino mit Hafermilch und ein Butterbrezel. Lukas möchte einen schwarzen Filterkaffee und ein Stück Apfelkuchen.

Während sie auf das Frühstück warten, planen sie ihren Ausflug für das nächste Wochenende. Sie wollen mit dem Regionalzug an den Tegernsee fahren, am Ufer spazieren gehen und bei gutem Wetter eine kleine Wanderung machen.`,
  },
  {
    id: "b1-energiewende",
    level: "B1",
    topic: "Science & Society",
    title: "Wie funktioniert die Energiewende?",
    text: `Unter dem Begriff „Energiewende“ versteht man in Deutschland den langfristigen Übergang von fossilen Brennstoffen wie Kohle, Öl und Erdgas zu erneuerbaren Energiequellen. Dazu gehören vor allem Windkraft, Solarenergie, Wasserkraft und Biomasse.

Eine zentrale Herausforderung dabei ist die Speicherung von Strom. Da die Sonne nicht immer scheint und der Wind nicht ständig weht, schwankt die Stromproduktion im Laufe des Tages. Deshalb investieren Forschungseinrichtungen und Unternehmen in leistungsfähige Batteriespeicher, intelligente Stromnetze und grünen Wasserstoff.

Gleichzeitig spielt die Energieeffizienz im Alltag eine große Rolle. Gut isolierte Gebäude, moderne Wärmepumpen und der Ausbau des öffentlichen Nahverkehrs helfen dabei, den gesamten Energieverbrauch spürbar zu senken.`,
  },
  {
    id: "b2-bauhaus",
    level: "B2",
    topic: "Architecture & Culture",
    title: "Das Bauhaus: Form folgt Funktion",
    text: `Als Walter Gropius im Jahr 1919 das Staatliche Bauhaus in Weimar gründete, verfolgte er eine radikale Vision: Die strenge Trennung zwischen bildender Kunst und praktischem Handwerk sollte aufgehoben werden. Architekten, Maler, Tischler und Weber arbeiteten erstmals unter einem Dach zusammen, um zeitgemäße Gebrauchsgegenstände für eine breite Bevölkerung zu entwerfen.

Charakteristisch für die Gestaltungssprache des Bauhauses sind klare geometrische Grundformen, reduzierte Farbpaletten und der bewusste Verzicht auf überflüssige Ornamente. Materialien wie Stahlrohr, Glas und Sichtbeton wurden nicht mehr verborgen, sondern offen als ästhetisches Prinzip gezeigt.

Obwohl die Schule bereits 1933 unter politischem Druck geschlossen werden musste, prägen ihre Ideen bis heute das internationale Produktdesign, die moderne Typografie und die Architektur weltweit.`,
  },
];

export const SAMPLE_URLS = [
  {
    label: "Wikipedia DE · Photosynthese",
    url: "https://de.wikipedia.org/wiki/Photosynthese",
  },
  {
    label: "Wikipedia DE · Bauhaus",
    url: "https://de.wikipedia.org/wiki/Bauhaus",
  },
];

export function formatStudyMaterialAsMarkdown(material: StudyMaterial): string {
  const lines: string[] = [];
  lines.push(`# ${material.title}`);
  lines.push(`CEFR Level: ${material.cefrLevel}`);
  lines.push("");

  if (material.summaryDe) {
    lines.push(`**Überblick (DE):** ${material.summaryDe}`);
  }
  if (material.summaryEn) {
    lines.push(`**Overview (EN):** ${material.summaryEn}`);
  }
  if (material.summaryMl) {
    lines.push(`**സംഗ്രഹം (ML):** ${material.summaryMl}`);
  }
  lines.push("");
  lines.push("## Study Sections");
  lines.push("");

  material.sections.forEach((sec, idx) => {
    lines.push(`### ${String(idx + 1).padStart(2, "0")}. Deutsch`);
    lines.push(sec.germanText);
    lines.push("");
    lines.push(`**Erklärung (DE):** ${sec.germanExplanation}`);
    lines.push("");
    lines.push("---");
    lines.push("");
    lines.push(`**English Translation:** ${sec.englishTranslation}`);
    lines.push("");
    lines.push(`**Meaning & Context (EN):** ${sec.englishExplanation}`);
    if (sec.malayalamTranslation || sec.malayalamExplanation) {
      lines.push("");
      if (sec.malayalamTranslation) {
        lines.push(`**മലയാളം പരിഭാഷ (ML):** ${sec.malayalamTranslation}`);
      }
      if (sec.malayalamExplanation) {
        lines.push(`**മലയാളം വിശദീകരണം (ML):** ${sec.malayalamExplanation}`);
      }
    }
    if (sec.keyVocabulary && sec.keyVocabulary.length > 0) {
      lines.push("");
      lines.push("**Key Vocabulary:**");
      sec.keyVocabulary.forEach((v) => {
        const mlPart = v.termMl ? ` · ${v.termMl}` : "";
        lines.push(`- **${v.termDe}** — ${v.termEn}${mlPart} (${v.note})`);
      });
    }
    lines.push("");
  });

  lines.push("## Comprehension Q&A");
  lines.push("");
  material.qaList.forEach((qa, idx) => {
    lines.push(`**Q${idx + 1} (DE):** ${qa.questionDe}`);
    lines.push(`*Q${idx + 1} (EN):* ${qa.questionEn}`);
    if (qa.questionMl) lines.push(`*Q${idx + 1} (ML):* ${qa.questionMl}`);
    lines.push(`- **Antwort (DE):** ${qa.answerDe}`);
    lines.push(`- **Answer (EN):** ${qa.answerEn}`);
    if (qa.answerMl) lines.push(`- **ഉത്തരം (ML):** ${qa.answerMl}`);
    lines.push("");
  });

  if (material.quizList && material.quizList.length > 0) {
    const letters = ["A", "B", "C", "D"];
    lines.push("## Content Quiz");
    lines.push("");
    material.quizList.forEach((quiz, idx) => {
      lines.push(`**Quiz ${idx + 1} (DE):** ${quiz.questionDe}`);
      lines.push(`*Quiz ${idx + 1} (EN):* ${quiz.questionEn}`);
      if (quiz.questionMl) lines.push(`*Quiz ${idx + 1} (ML):* ${quiz.questionMl}`);
      quiz.options.forEach((opt, oIdx) => {
        const mark = oIdx === quiz.correctIndex ? " [Correct]" : "";
        const mlOpt = opt.textMl ? ` · ${opt.textMl}` : "";
        lines.push(`- ${letters[oIdx] ?? oIdx + 1}) ${opt.textDe} — ${opt.textEn}${mlOpt}${mark}`);
      });
      lines.push(`- **Erklärung (DE):** ${quiz.explanationDe}`);
      lines.push(`- **Explanation (EN):** ${quiz.explanationEn}`);
      if (quiz.explanationMl) lines.push(`- **വിശദീകരണം (ML):** ${quiz.explanationMl}`);
      lines.push("");
    });
  }

  if (material.examPaper && material.examPaper.parts.length > 0) {
    const exam = material.examPaper;
    lines.push("## Exam Question Paper / Prüfungsbogen");
    lines.push("");
    lines.push(`### ${exam.examTitleDe}`);
    lines.push(`*${exam.examTitleEn}*`);
    if (exam.examTitleMl) lines.push(`*${exam.examTitleMl}*`);
    lines.push(`Duration: ${exam.durationMinutes} min · Total Marks: ${exam.totalMarks}`);
    lines.push("");
    lines.push(`**Hinweise (DE):** ${exam.instructionsDe}`);
    lines.push(`**Instructions (EN):** ${exam.instructionsEn}`);
    if (exam.instructionsMl) lines.push(`**നിർദ്ദേശങ്ങൾ (ML):** ${exam.instructionsMl}`);
    lines.push("");

    exam.parts.forEach((part, pIdx) => {
      lines.push(
        `### Teil ${pIdx + 1}: ${part.partTitleDe} / Part ${pIdx + 1}: ${part.partTitleEn} (${part.marks} marks)`
      );
      if (part.partTitleMl) lines.push(`*${part.partTitleMl}*`);
      lines.push(`- **DE:** ${part.instructionsDe}`);
      lines.push(`- **EN:** ${part.instructionsEn}`);
      if (part.instructionsMl) lines.push(`- **ML:** ${part.instructionsMl}`);
      lines.push("");

      part.questions.forEach((q, qIdx) => {
        lines.push(`**Q${pIdx + 1}.${qIdx + 1} (${q.marks} marks) — DE:** ${q.promptDe}`);
        lines.push(`*Q${pIdx + 1}.${qIdx + 1} — EN:* ${q.promptEn}`);
        if (q.promptMl) lines.push(`*Q${pIdx + 1}.${qIdx + 1} — ML:* ${q.promptMl}`);
        lines.push(`- **Musterlösung (DE):** ${q.modelAnswerDe}`);
        lines.push(`- **Model Answer (EN):** ${q.modelAnswerEn}`);
        if (q.modelAnswerMl) lines.push(`- **മാതൃകാ ഉത്തരം (ML):** ${q.modelAnswerMl}`);
        lines.push("");
      });
    });
  }

  return lines.join("\n");
}
