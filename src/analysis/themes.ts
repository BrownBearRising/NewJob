// Abgleich Anzeigen ↔ Lebenslauf. Regeln sind bewusst einfach und nachvollziehbar (Regex auf Text).
export interface Theme {
  id: string;
  name: string;
  job: RegExp; // kommt in der Anzeige vor
  cv: RegExp; // steht im Lebenslauf → ✓
  evidence?: RegExp; // verwandte Belege im Lebenslauf → vermutlich nur Formulierung
  wording?: string; // Formulierungsvorschlag
  gap?: string; // Hinweis zum Schließen der echten Lücke
}

export const THEMES: Theme[] = [
  { id: 'years', name: 'Mehrjährige Berufserfahrung', job: /langjährig|\d+\+? jahre|mehrjährig|\b\d+\+? years|years of experience/i, cv: /\b\d+\+?\s*jahre\b/i, evidence: /\b(0[1-9]|1[0-2])\/20\d\d|seit\s+\d{4}/i, wording: 'Im Kurzprofil die Jahre nennen (z. B. „9 Jahre Berufserfahrung“) – bisher steht nur „mehrjährig“.' },
  { id: 'english', name: 'Englischkenntnisse', job: /englisch|english/i, cv: /englisch/i },
  { id: 'lead', name: 'Teamführung', job: /teamführung|führung|team lead|führen|leadership/i, cv: /teamführung|führung|koordination eines/i },
  { id: 'tools', name: 'Jira / Test- & ALM-Tools', job: /jira|xray|azure devops|quality center|testrail/i, cv: /jira|codebeamer/i },
  { id: 'req-tools', name: 'DOORS / Polarion / Xray', job: /doors|polarion|reqtify|xray/i, cv: /doors|polarion|reqtify|xray/i, evidence: /codebeamer|jira/i, wording: 'Codebeamer als ALM-Werkzeug erklären („vergleichbar mit DOORS/Polarion“).', gap: 'Konkretes Werkzeug fehlt; ähnliche Tools nennen und Lernbereitschaft zeigen.' },
  { id: 'agile', name: 'Agil (Scrum / Kanban / SAFe)', job: /scrum|kanban|safe\b|scaled agile|agil/i, cv: /scrum|kanban|agil|sprint/i, evidence: /user stor/i, wording: 'Wenn ihr in Sprints arbeitet: „agile Testspezifikation (User Stories)“ bzw. Scrum ausdrücklich nennen.', gap: 'Scrum-Grundlagen (z. B. Scrum Master/PSM-Kurs) – nur wenn du nicht agil arbeitest.' },
  { id: 'reporting', name: 'Reporting / Planung / Fortschritt', job: /reporting|fortschritt|arbeitsplanung|zeitplan|meilenstein/i, cv: /reporting|zeitplan|meilenstein/i },
  { id: 'stakeholder', name: 'Stakeholder / Kommunikation', job: /stakeholder/i, cv: /stakeholder/i },
  { id: 'python', name: 'Python / Programmierung', job: /python|java\b|c\+\+|c#|javascript/i, cv: /python/i },
  { id: 'risk', name: 'Risikomanagement', job: /risiko|risk/i, cv: /risikomanagement|risikoidentifikation/i, evidence: /risiken|eskalation/i, wording: '„Eskalation von Risiken“ zu „Risikoidentifikation und -eskalation“ ausbauen.' },
  { id: 'net', name: 'Netzwerke (Grundlagen, TCP/IP, Analyse)', job: /ip-netz|tcp|netzwerk|ipv4|ipv6/i, cv: /tcp\/ip|wireshark|ethernet/i },
  { id: 'net-adv', name: 'Vertiefte Netzwerke (OSPF, BGP, VPN, Tunneling)', job: /ospf|bgp|vpn|tunnel|\bgre\b|l2tp/i, cv: /ospf|bgp|vpn/i, gap: 'Routing/Switching steht nur unter „Grundlagen“. Hast du OSPF/BGP/VPN praktisch genutzt? Dann unten „Habe ich“ wählen und nach oben ziehen; sonst ist es für Netzwerk-Testrollen die größte fachliche Lücke.' },
  { id: 'embedded', name: 'Embedded / HiL / Labor', job: /embedded|elektronik|hil\b|hardware-in|labor/i, cv: /hil|prüfplatz|embedded/i },
  { id: 'reqs', name: 'Requirements / Spezifikation / Traceability', job: /requirement|anforderungsmanage|traceab|spezifikation|specification/i, cv: /requirements engineering|anforderungsmanagement/i, evidence: /anforderung|spezifikation|traceab/i, wording: 'Begriff „Requirements Engineering“ ergänzen (HMI-Spezifikation und Ableitung von Tests aus Anforderungen belegen es).' },
  { id: 'budget', name: 'Budget / Kostenverantwortung', job: /budget|kosten/i, cv: /budget|kostenverantwortung|ressourcenverantwortung/i, gap: 'Nicht belegt. Falls es je Ressourcen-/Kostenplanung gab, konkret nennen (auch Schätzung); sonst für reine PM-Rollen ein Hindernis.' },
  { id: 'vv', name: 'Verifikation & Validierung', job: /verifikation|validierung|validation|verification|v&v/i, cv: /validierung|validation/i },
  { id: 'testmgmt', name: 'Testmanagement / Teststrategie', job: /testmanage|teststrateg|testplan|test plan|test lead/i, cv: /testmanage|teststrategie|testplanung/i },
  { id: 'testauto', name: 'Testautomatisierung', job: /testautomati|automated test|automatisierte test/i, cv: /testautomatisierung|automatisierte/i },
  { id: 'systest', name: 'System-/Integrations-/Abnahmetest', job: /systemtest|system test|integrationstest|abnahmetest|feldtest/i, cv: /systemtest|integrationstest|abnahmetest|system-/i },
  { id: 'pmcert', name: 'PM-Zertifikat (PMP, PRINCE2, IPMA)', job: /pmp|prince2|ipma|\bpmi\b/i, cv: /pmp|prince2|ipma/i, gap: 'Zertifikat fehlt – nur für klassische PM-Rollen nötig; PRINCE2 Foundation/IPMA Level D sind erreichbar.' },
  { id: 'istqb', name: 'ISTQB', job: /istqb/i, cv: /istqb/i, gap: 'ISTQB Foundation nachholen – bei Testmanager-Rollen häufig Muss oder erwünscht.' },
  { id: 'cicd', name: 'CI/CD / DevOps', job: /ci\/cd|devops|continuous integration|pipeline/i, cv: /ci\/cd|jenkins|gitlab|pipeline/i, gap: 'Nur Git/Docker-Grundlagen belegt. Praxis mit Jenkins/GitLab-CI aufbauen und nennen.' },
  { id: 'security', name: 'IT-Sicherheit', job: /it-sicherheit|security|cyber/i, cv: /it-sicherheit|security/i, gap: 'Keine Belege – für Systemintegrations-/Sicherheitsrollen (z. B. Defence) eine echte Lücke.' },
  { id: 'size', name: 'Große Projekte (100+ Personen, Near-/Offshore)', job: /100\+|principal|near-?\s?\/?\s?offshore/i, cv: /\b(100|[2-9]\d{2})\s*(mitarbeit|personen)/i, gap: 'Projektgröße liegt deutlich über deiner Erfahrung (max. ca. 25 Personen) – diese Stellen eher auslassen.' },
  { id: 'sap', name: 'SAP', job: /\bsap\b/i, cv: /\bsap\b/i, gap: 'Nicht dein Profil – im Radar als Ausschluss eintragen.' },
  { id: 'aspice', name: 'ASPICE / ISO 26262', job: /aspice|26262/i, cv: /aspice|26262/i, gap: 'Keine Erfahrung; in Automotive-Anzeigen vermutlich häufig – Grundlagenkurs prüfen.' },
];

export type Status = 'ok' | 'wording' | 'gap';
export interface Row { theme: Theme; count: number; total: number; status: Status }

export function analyze(jobTexts: string[], cvText: string): Row[] {
  const total = jobTexts.length;
  return THEMES.map((t) => {
    const count = jobTexts.filter((x) => t.job.test(x)).length;
    const status: Status = t.cv.test(cvText) ? 'ok' : t.evidence?.test(cvText) && t.wording ? 'wording' : 'gap';
    return { theme: t, count, total, status };
  }).filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
}
