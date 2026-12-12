import { jsPDF } from 'jspdf';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import type { MeetingSummary } from '../../shared/types.ts';

export function summaryToPlainText(summary: MeetingSummary, windowLabel: string): string {
  const lines: string[] = [];
  lines.push(`MEETCATCHUP SUMMARY: ${summary.meetingTitle || 'Meeting Catch-Up'}`);
  lines.push(`Window: ${windowLabel}`);
  lines.push(`Language: ${summary.summaryLanguage} (Meeting detected: ${summary.detectedLanguage})`);
  lines.push('');

  if (summary.contextSoFar) {
    lines.push('CONTEXT SO FAR:');
    lines.push(summary.contextSoFar);
    lines.push('');
  }

  lines.push('QUICK SUMMARY (TL;DR):');
  lines.push(summary.tldr);
  lines.push('');

  if (summary.mentionsOfUser.length > 0) {
    lines.push('MENTIONS OF YOU:');
    for (const m of summary.mentionsOfUser) {
      lines.push(`- [${m.timestamp || 'unclear'}] ${m.speaker} (${m.type}): ${m.excerpt}`);
    }
    lines.push('');
  }

  lines.push('SPEAKER-WISE SUMMARY:');
  for (const s of summary.speakers) {
    lines.push(`\n${s.name} (${s.speakingTimeFormatted})`);
    for (const p of s.points) lines.push(`  • Point: ${p}`);
    for (const o of s.opinions) lines.push(`  • Opinion: ${o}`);
    for (const q of s.questions) lines.push(`  • Question: ${q}`);
    for (const c of s.commitments) lines.push(`  • Commitment: ${c}`);
  }
  lines.push('');

  lines.push('CONVERSATION FLOW:');
  for (const topic of summary.conversationFlow) {
    lines.push(`\n[${topic.startTime} - ${topic.endTime}] ${topic.topic}`);
    lines.push(`  ${topic.summary}`);
    for (const inter of topic.interactions) {
      lines.push(`  ↔ Interaction: ${inter}`);
    }
    for (const entry of topic.entries) {
      lines.push(`  - [${entry.timestamp}] ${entry.speaker}: ${entry.summary}`);
    }
  }
  lines.push('');

  lines.push('KEY DECISIONS:');
  if (summary.keyDecisions.length === 0) {
    lines.push('- None explicitly agreed.');
  } else {
    for (const d of summary.keyDecisions) {
      lines.push(
        `- ${d.decision} (Agreed by: ${d.agreedBy.join(', ') || 'unclear'}${d.timestamp ? ` @ ${d.timestamp}` : ''})`
      );
    }
  }
  lines.push('');

  lines.push('ACTION ITEMS:');
  if (summary.actionItems.length === 0) {
    lines.push('- None mentioned.');
  } else {
    for (const a of summary.actionItems) {
      lines.push(`- ${a.task} — Owner: ${a.owner || 'unclear'} | Deadline: ${a.deadline || 'unclear'}`);
    }
  }
  lines.push('');

  lines.push('OPEN QUESTIONS / UNRESOLVED ISSUES:');
  if (summary.openQuestions.length === 0) {
    lines.push('- None.');
  } else {
    for (const q of summary.openQuestions) {
      lines.push(`- ${q.question} (Raised by: ${q.raisedBy || 'Unknown Speaker'} | Status: ${q.status})`);
    }
  }
  lines.push('');

  lines.push('IMPORTANT NUMBERS, DATES & LINKS:');
  if (summary.importantDetails.length === 0) {
    lines.push('- None.');
  } else {
    for (const d of summary.importantDetails) {
      lines.push(`- [${d.category.toUpperCase()}] ${d.value} — ${d.context}`);
    }
  }

  return lines.join('\n');
}

export async function exportSummaryAsPdf(summary: MeetingSummary, windowLabel: string): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const maxWidth = doc.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 50;

  const ensureSpace = (needed = 24) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = 50;
    }
  };

  const addHeading = (text: string) => {
    ensureSpace(32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(30, 41, 59);
    doc.text(text, margin, y);
    y += 18;
  };

  const addParagraph = (text: string, indent = 0, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const wrapped = doc.splitTextToSize(text, maxWidth - indent) as string[];
    for (const line of wrapped) {
      ensureSpace(15);
      doc.text(line, margin + indent, y);
      y += 14;
    }
    y += 4;
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(summary.meetingTitle || 'MeetCatchUp Summary', margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Window: ${windowLabel}  |  Language: ${summary.summaryLanguage}`, margin, y);
  y += 22;

  if (summary.contextSoFar) {
    addHeading('Context So Far');
    addParagraph(summary.contextSoFar);
  }

  addHeading('Quick Summary (TL;DR)');
  addParagraph(summary.tldr);

  if (summary.mentionsOfUser.length > 0) {
    addHeading('Anything That Mentions You');
    for (const m of summary.mentionsOfUser) {
      addParagraph(`• [${m.timestamp || 'unclear'}] ${m.speaker} (${m.type}): ${m.excerpt}`, 8);
    }
  }

  addHeading('Speaker-wise Summary');
  for (const s of summary.speakers) {
    addParagraph(`${s.name} — ${s.speakingTimeFormatted}`, 0, true);
    for (const p of s.points) addParagraph(`• Point: ${p}`, 12);
    for (const o of s.opinions) addParagraph(`• Opinion: ${o}`, 12);
    for (const q of s.questions) addParagraph(`• Question: ${q}`, 12);
    for (const c of s.commitments) addParagraph(`• Commitment: ${c}`, 12);
  }

  addHeading('Conversation Flow');
  for (const t of summary.conversationFlow) {
    addParagraph(`[${t.startTime} – ${t.endTime}] ${t.topic}`, 0, true);
    addParagraph(t.summary, 10);
    for (const inter of t.interactions) addParagraph(`↔ ${inter}`, 14);
    for (const e of t.entries) addParagraph(`• [${e.timestamp}] ${e.speaker}: ${e.summary}`, 14);
  }

  addHeading('Key Decisions');
  if (summary.keyDecisions.length === 0) addParagraph('None explicitly agreed.', 8);
  for (const d of summary.keyDecisions) {
    addParagraph(`• ${d.decision} (Agreed by: ${d.agreedBy.join(', ') || 'unclear'})`, 8);
  }

  addHeading('Action Items');
  if (summary.actionItems.length === 0) addParagraph('None mentioned.', 8);
  for (const a of summary.actionItems) {
    addParagraph(`• ${a.task} — Owner: ${a.owner || 'unclear'} | Deadline: ${a.deadline || 'unclear'}`, 8);
  }

  addHeading('Open Questions & Unresolved Issues');
  if (summary.openQuestions.length === 0) addParagraph('None.', 8);
  for (const q of summary.openQuestions) {
    addParagraph(`• ${q.question} (Raised by: ${q.raisedBy} | ${q.status})`, 8);
  }

  addHeading('Important Numbers, Dates & Links');
  if (summary.importantDetails.length === 0) addParagraph('None.', 8);
  for (const d of summary.importantDetails) {
    addParagraph(`• [${d.category.toUpperCase()}] ${d.value}: ${d.context}`, 8);
  }

  const safeName = (summary.meetingTitle || 'meet-catchup-summary')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`${safeName || 'meet-catchup'}.pdf`);
}

export async function exportSummaryAsDocx(summary: MeetingSummary, windowLabel: string): Promise<void> {
  const children: Paragraph[] = [];

  const heading = (text: string) =>
    children.push(
      new Paragraph({
        text,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 100 },
      })
    );

  const para = (text: string, boldPrefix?: string) =>
    children.push(
      new Paragraph({
        spacing: { after: 80 },
        children: boldPrefix
          ? [new TextRun({ text: boldPrefix, bold: true }), new TextRun(text)]
          : [new TextRun(text)],
      })
    );

  children.push(
    new Paragraph({
      text: summary.meetingTitle || 'MeetCatchUp Summary',
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 80 },
    })
  );
  para(`Window: ${windowLabel} | Language: ${summary.summaryLanguage}`);

  if (summary.contextSoFar) {
    heading('Context So Far');
    para(summary.contextSoFar);
  }

  heading('Quick Summary (TL;DR)');
  para(summary.tldr);

  if (summary.mentionsOfUser.length > 0) {
    heading('Anything That Mentions You');
    for (const m of summary.mentionsOfUser) {
      para(`[${m.timestamp || 'unclear'}] ${m.speaker} (${m.type}): ${m.excerpt}`, '• ');
    }
  }

  heading('Speaker-wise Summary');
  for (const s of summary.speakers) {
    para(` (${s.speakingTimeFormatted})`, s.name);
    for (const p of s.points) para(p, '  • Point: ');
    for (const o of s.opinions) para(o, '  • Opinion: ');
    for (const q of s.questions) para(q, '  • Question: ');
    for (const c of s.commitments) para(c, '  • Commitment: ');
  }

  heading('Conversation Flow');
  for (const t of summary.conversationFlow) {
    para(` ${t.topic}`, `[${t.startTime} – ${t.endTime}]`);
    para(t.summary);
    for (const inter of t.interactions) para(inter, '  ↔ ');
    for (const e of t.entries) para(`[${e.timestamp}] ${e.speaker}: ${e.summary}`, '  • ');
  }

  heading('Key Decisions');
  if (summary.keyDecisions.length === 0) para('None explicitly agreed.');
  for (const d of summary.keyDecisions) {
    para(`${d.decision} (Agreed by: ${d.agreedBy.join(', ') || 'unclear'})`, '• ');
  }

  heading('Action Items');
  if (summary.actionItems.length === 0) para('None mentioned.');
  for (const a of summary.actionItems) {
    para(`${a.task} — Owner: ${a.owner || 'unclear'} | Deadline: ${a.deadline || 'unclear'}`, '• ');
  }

  heading('Open Questions & Unresolved Issues');
  if (summary.openQuestions.length === 0) para('None.');
  for (const q of summary.openQuestions) {
    para(`${q.question} (Raised by: ${q.raisedBy} | ${q.status})`, '• ');
  }

  heading('Important Numbers, Dates & Links');
  if (summary.importantDetails.length === 0) para('None.');
  for (const d of summary.importantDetails) {
    para(`[${d.category.toUpperCase()}] ${d.value}: ${d.context}`, '• ');
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (summary.meetingTitle || 'meet-catchup-summary')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  a.href = url;
  a.download = `${safeName || 'meet-catchup'}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
