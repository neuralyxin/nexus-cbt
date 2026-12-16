import type { SubjectId } from "@/lib/types";

// NCERT Hindi-medium terminology. The generator is told to use these exact Hindi terms.
// DRAFT: reviewed by a teacher in Phase 4 through the glossary editor. Add terms, never silently rename.

export interface GlossaryTerm {
  en: string;
  hi: string;
  subject: SubjectId;
}

const g = (subject: SubjectId, pairs: Array<[string, string]>): GlossaryTerm[] => pairs.map(([en, hi]) => ({ en, hi, subject }));

export const GLOSSARY: GlossaryTerm[] = [
  ...g("physics", [
    ["electric field", "विद्युत क्षेत्र"],
    ["electric charge", "विद्युत आवेश"],
    ["electric current", "विद्युत धारा"],
    ["resistance", "प्रतिरोध"],
    ["resistivity", "विशिष्ट प्रतिरोध"],
    ["capacitor", "संधारित्र"],
    ["capacitance", "धारिता"],
    ["potential difference", "विभवांतर"],
    ["magnetic field", "चुंबकीय क्षेत्र"],
    ["electromagnetic induction", "विद्युत चुंबकीय प्रेरण"],
    ["inductance", "प्रेरकत्व"],
    ["alternating current", "प्रत्यावर्ती धारा"],
    ["refraction", "अपवर्तन"],
    ["reflection", "परावर्तन"],
    ["interference", "व्यतिकरण"],
    ["diffraction", "विवर्तन"],
    ["polarisation", "ध्रुवण"],
    ["photoelectric effect", "प्रकाश-विद्युत प्रभाव"],
    ["work function", "कार्य फलन"],
    ["nucleus", "नाभिक"],
    ["binding energy", "बंधन ऊर्जा"],
    ["semiconductor", "अर्धचालक"],
    ["wavelength", "तरंगदैर्ध्य"],
    ["frequency", "आवृत्ति"],
    ["circuit", "परिपथ"],
    ["Ohm's law", "ओम का नियम"],
    ["Kirchhoff's rules", "किरचॉफ के नियम"],
    ["drift velocity", "अपवाह वेग"],
    ["voltage", "विभवांतर"],
  ]),
  ...g("chemistry", [
    ["solution", "विलयन"],
    ["solute", "विलेय"],
    ["solvent", "विलायक"],
    ["molarity", "मोलरता"],
    ["electrolyte", "विद्युत-अपघट्य"],
    ["electrode", "इलेक्ट्रोड"],
    ["electrochemical cell", "विद्युत रासायनिक सेल"],
    ["rate of reaction", "अभिक्रिया वेग"],
    ["order of reaction", "अभिक्रिया की कोटि"],
    ["catalyst", "उत्प्रेरक"],
    ["ligand", "लिगेंड"],
    ["coordination number", "उपसहसंयोजन संख्या"],
    ["aldehyde", "ऐल्डिहाइड"],
    ["ketone", "कीटोन"],
    ["carboxylic acid", "कार्बोक्सिलिक अम्ल"],
    ["amine", "ऐमीन"],
    ["oxidation", "ऑक्सीकरण"],
    ["reduction", "अपचयन"],
    ["vapour pressure", "वाष्प दाब"],
  ]),
  ...g("maths", [
    ["derivative", "अवकलज"],
    ["integral", "समाकलन"],
    ["differential equation", "अवकल समीकरण"],
    ["matrix", "आव्यूह"],
    ["determinant", "सारणिक"],
    ["vector", "सदिश"],
    ["probability", "प्रायिकता"],
    ["function", "फलन"],
    ["continuity", "सांतत्य"],
    ["maxima", "उच्चिष्ठ"],
    ["minima", "निम्निष्ठ"],
    ["relation", "संबंध"],
  ]),
  ...g("biology", [
    ["photosynthesis", "प्रकाश संश्लेषण"],
    ["fertilisation", "निषेचन"],
    ["pollination", "परागण"],
    ["gamete", "युग्मक"],
    ["gene", "जीन"],
    ["allele", "ऐलील"],
    ["transcription", "अनुलेखन"],
    ["mutation", "उत्परिवर्तन"],
    ["ecosystem", "पारितंत्र"],
    ["population", "समष्टि"],
    ["evolution", "विकास"],
    ["antibody", "प्रतिरक्षी"],
    ["vaccine", "टीका"],
  ]),
];

export function glossaryFor(subject: SubjectId): GlossaryTerm[] {
  return GLOSSARY.filter((t) => t.subject === subject);
}
