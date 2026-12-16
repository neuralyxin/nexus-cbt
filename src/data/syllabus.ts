import type { Bilingual, ClassLevel, SubjectId } from "@/lib/types";

// DRAFT SEED, version "upmsp-2026-27-draft". Chapter numbers and names (English and Hindi) were checked
// against the official NCERT textbook contents pages (ncert.nic.in/textbook.php, "Reprint 2026-27" editions)
// for Classes 11 and 12 Physics, Chemistry, Mathematics and Biology; only Class 11 Physics ch 14 (तरंगें) and
// Class 11 Maths/Chemistry Hindi spellings read from low-resolution scans are unconfirmed. Chapter numbering follows the NCERT 2023-24 rationalised
// textbooks. Phase 4 replaces this with the official UPMSP syllabus import and cross-check; until then
// treat topic lists as indicative, and Class 11 as chapter-level only.

export const SYLLABUS_VERSION = "upmsp-2026-27-draft";

export type ExamTag = "board" | "jee_main" | "jee_adv" | "neet";

export interface SyllabusTopic {
  id: string;
  name: Bilingual;
  /** Hidden from new tests and the builder, but existing questions that point at it keep resolving. */
  retired?: boolean;
}

export interface SyllabusChapter {
  id: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  num: number;
  name: Bilingual;
  tags: ExamTag[];
  topics: SyllabusTopic[];
  retired?: boolean;
}

const PREFIX: Record<SubjectId, string> = { physics: "phy", chemistry: "chem", maths: "mat", biology: "bio" };
const TAGS: Record<SubjectId, ExamTag[]> = {
  physics: ["board", "jee_main", "jee_adv", "neet"],
  chemistry: ["board", "jee_main", "jee_adv", "neet"],
  maths: ["board", "jee_main", "jee_adv"],
  biology: ["board", "neet"],
};

type TopicTuple = [slug: string, en: string, hi: string];

function chapter(subject: SubjectId, classLevel: ClassLevel, num: number, en: string, hi: string, topics: TopicTuple[] = []): SyllabusChapter {
  const id = `${PREFIX[subject]}${classLevel}-${String(num).padStart(2, "0")}`;
  return {
    id,
    subject,
    classLevel,
    num,
    name: { en, hi },
    tags: TAGS[subject],
    topics: topics.map(([slug, tEn, tHi]) => ({ id: `${id}-${slug}`, name: { en: tEn, hi: tHi } })),
  };
}

const p12 = (n: number, en: string, hi: string, t: TopicTuple[]) => chapter("physics", 12, n, en, hi, t);
const c12 = (n: number, en: string, hi: string, t: TopicTuple[]) => chapter("chemistry", 12, n, en, hi, t);
const m12 = (n: number, en: string, hi: string, t: TopicTuple[]) => chapter("maths", 12, n, en, hi, t);
const b12 = (n: number, en: string, hi: string, t: TopicTuple[]) => chapter("biology", 12, n, en, hi, t);

const CLASS_12: SyllabusChapter[] = [
  p12(1, "Electric Charges and Fields", "वैद्युत आवेश तथा क्षेत्र", [["coulomb", "Coulomb's law", "कूलॉम का नियम"], ["field", "Electric field and field lines", "विद्युत क्षेत्र एवं क्षेत्र रेखाएँ"], ["gauss", "Gauss's law and applications", "गाउस का नियम और उसके अनुप्रयोग"]]),
  p12(2, "Electrostatic Potential and Capacitance", "स्थिरवैद्युत विभव तथा धारिता", [["potential", "Electric potential and potential energy", "विद्युत विभव एवं स्थितिज ऊर्जा"], ["equipotential", "Equipotential surfaces", "समविभव पृष्ठ"], ["capacitor", "Capacitors and dielectrics", "संधारित्र एवं परावैद्युत"]]),
  p12(3, "Current Electricity", "विद्युत धारा", [["ohm", "Ohm's law and resistivity", "ओम का नियम एवं विशिष्ट प्रतिरोध"], ["kirchhoff", "Kirchhoff's rules", "किरचॉफ के नियम"], ["bridge", "Wheatstone bridge and potentiometer", "व्हीटस्टोन सेतु एवं विभवमापी"]]),
  p12(4, "Moving Charges and Magnetism", "गतिमान आवेश और चुंबकत्व", [["lorentz", "Lorentz force", "लॉरेंज बल"], ["biot", "Biot-Savart law and Ampere's law", "बायो-सावर्ट नियम एवं ऐम्पियर का नियम"], ["galvanometer", "Moving coil galvanometer", "चल कुंडली धारामापी"]]),
  p12(5, "Magnetism and Matter", "चुंबकत्व एवं द्रव्य", [["bar", "Bar magnet and magnetic dipole", "छड़ चुंबक एवं चुंबकीय द्विध्रुव"], ["earth", "Earth's magnetism", "पृथ्वी का चुंबकत्व"], ["materials", "Dia-, para- and ferromagnetism", "प्रतिचुंबकत्व, अनुचुंबकत्व एवं लौहचुंबकत्व"]]),
  p12(6, "Electromagnetic Induction", "वैद्युतचुंबकीय प्रेरण", [["faraday", "Faraday's and Lenz's laws", "फैराडे एवं लेन्ज़ के नियम"], ["motional", "Motional emf", "गतिक विद्युत वाहक बल"], ["inductance", "Self and mutual inductance", "स्वप्रेरकत्व एवं अन्योन्य प्रेरकत्व"]]),
  p12(7, "Alternating Current", "प्रत्यावर्ती धारा", [["lcr", "LCR series circuit", "LCR श्रेणी परिपथ"], ["resonance", "Resonance and power", "अनुनाद एवं शक्ति"], ["transformer", "Transformers", "ट्रांसफॉर्मर"]]),
  p12(8, "Electromagnetic Waves", "वैद्युतचुंबकीय तरंगें", [["displacement", "Displacement current", "विस्थापन धारा"], ["spectrum", "Electromagnetic spectrum", "विद्युत चुंबकीय स्पेक्ट्रम"]]),
  p12(9, "Ray Optics and Optical Instruments", "किरण प्रकाशिकी एवं प्रकाशिक यंत्र", [["reflection", "Reflection and refraction", "परावर्तन एवं अपवर्तन"], ["lenses", "Lenses and lens maker's formula", "लेंस एवं लेंस निर्माता सूत्र"], ["instruments", "Prism, microscope and telescope", "प्रिज़्म, सूक्ष्मदर्शी एवं दूरदर्शी"]]),
  p12(10, "Wave Optics", "तरंग-प्रकाशिकी", [["huygens", "Huygens principle", "हाइगेन्स का सिद्धांत"], ["young", "Interference and Young's experiment", "व्यतिकरण एवं यंग का प्रयोग"], ["diffraction", "Diffraction and polarisation", "विवर्तन एवं ध्रुवण"]]),
  p12(11, "Dual Nature of Radiation and Matter", "विकिरण तथा द्रव्य की द्वैत प्रकृति", [["photoelectric", "Photoelectric effect", "प्रकाश-विद्युत प्रभाव"], ["debroglie", "de Broglie wavelength", "डी-ब्रॉग्ली तरंगदैर्ध्य"]]),
  p12(12, "Atoms", "परमाणु", [["rutherford", "Rutherford's model", "रदरफोर्ड का मॉडल"], ["bohr", "Bohr model and hydrogen spectrum", "बोर मॉडल एवं हाइड्रोजन स्पेक्ट्रम"]]),
  p12(13, "Nuclei", "नाभिक", [["binding", "Binding energy", "बंधन ऊर्जा"], ["radioactivity", "Radioactivity and decay law", "रेडियोऐक्टिवता एवं क्षय नियम"], ["fission", "Fission and fusion", "नाभिकीय विखंडन एवं संलयन"]]),
  p12(14, "Semiconductor Electronics: Materials, Devices and Simple Circuits", "अर्धचालक इलेक्ट्रॉनिकी– पदार्थ, युक्तियाँ तथा सरल परिपथ", [["pn", "p-n junction", "p-n संधि"], ["diode", "Diode applications", "डायोड के अनुप्रयोग"], ["logic", "Logic gates", "तर्क द्वार"]]),

  c12(1, "Solutions", "विलयन", [["concentration", "Concentration terms", "सांद्रता के पद"], ["raoult", "Raoult's law and vapour pressure", "राउल्ट का नियम एवं वाष्प दाब"], ["colligative", "Colligative properties", "अणुसंख्य गुणधर्म"]]),
  c12(2, "Electrochemistry", "वैद्युतरसायन", [["cells", "Galvanic cells and EMF", "गैल्वेनी सेल एवं विद्युत वाहक बल"], ["nernst", "Nernst equation", "नर्न्स्ट समीकरण"], ["conductance", "Conductance and electrolysis", "चालकता एवं वैद्युत अपघटन"]]),
  c12(3, "Chemical Kinetics", "रासायनिक बलगतिकी", [["rate", "Rate of reaction and order", "अभिक्रिया वेग एवं कोटि"], ["integrated", "Integrated rate equations", "समाकलित वेग समीकरण"], ["arrhenius", "Arrhenius equation", "आरहेनियस समीकरण"]]),
  c12(4, "The d- and f-Block Elements", "d-एवं f-ब्लॉक के तत्व", [["transition", "Properties of transition elements", "संक्रमण तत्त्वों के गुणधर्म"], ["compounds", "Potassium dichromate and permanganate", "पोटैशियम डाइक्रोमेट एवं परमैंगनेट"], ["fblock", "Lanthanoids and actinoids", "लैन्थेनॉयड एवं ऐक्टिनॉयड"]]),
  c12(5, "Coordination Compounds", "उपसहसंयोजन यौगिक", [["werner", "Werner's theory and nomenclature", "वर्नर सिद्धांत एवं नामकरण"], ["bonding", "Bonding: VBT and CFT", "आबंधन: VBT एवं CFT"], ["isomerism", "Isomerism in coordination compounds", "उपसहसंयोजन यौगिकों में समावयवता"]]),
  c12(6, "Haloalkanes and Haloarenes", "हैलोऐल्केन तथा हैलोऐरीन", [["substitution", "Nucleophilic substitution (SN1, SN2)", "नाभिकरागी प्रतिस्थापन (SN1, SN2)"], ["preparation", "Preparation and properties", "विरचन एवं गुणधर्म"], ["haloarenes", "Haloarenes", "हैलोऐरीन"]]),
  c12(7, "Alcohols, Phenols and Ethers", "ऐल्कोहॉल, फ़ीनॉल एवं ईथर", [["preparation", "Preparation of alcohols and phenols", "ऐल्कोहॉल एवं फ़ीनॉल का विरचन"], ["reactions", "Reactions of alcohols, phenols and ethers", "ऐल्कोहॉल, फ़ीनॉल एवं ईथर की अभिक्रियाएँ"]]),
  c12(8, "Aldehydes, Ketones and Carboxylic Acids", "ऐल्डिहाइड, कीटोन एवं कार्बोक्सिलिक अम्ल", [["nomenclature", "Nomenclature and preparation", "नामकरण एवं विरचन"], ["addition", "Nucleophilic addition, aldol and Cannizzaro", "नाभिकरागी योग, ऐल्डोल एवं कैनिजारो"], ["acids", "Carboxylic acids", "कार्बोक्सिलिक अम्ल"]]),
  c12(9, "Amines", "ऐमीन", [["basicity", "Classification and basicity", "वर्गीकरण एवं क्षारकता"], ["diazonium", "Reactions and diazonium salts", "अभिक्रियाएँ एवं डाइऐज़ोनियम लवण"]]),
  c12(10, "Biomolecules", "जैव-अणु", [["carbohydrates", "Carbohydrates", "कार्बोहाइड्रेट"], ["proteins", "Proteins and enzymes", "प्रोटीन एवं एन्जाइम"], ["nucleic", "Vitamins and nucleic acids", "विटामिन एवं न्यूक्लीक अम्ल"]]),

  m12(1, "Relations and Functions", "संबंध एवं फलन", [["relations", "Types of relations", "संबंधों के प्रकार"], ["functions", "One-one, onto and composite functions", "एकैकी, आच्छादक एवं संयुक्त फलन"], ["inverse", "Invertible functions", "व्युत्क्रमणीय फलन"]]),
  m12(2, "Inverse Trigonometric Functions", "प्रतिलोम त्रिकोणमितीय फलन", [["principal", "Principal value branches", "मुख्य मान शाखाएँ"], ["properties", "Properties of inverse trigonometric functions", "प्रतिलोम त्रिकोणमितीय फलनों के गुणधर्म"]]),
  m12(3, "Matrices", "आव्यूह", [["operations", "Types and operations", "प्रकार एवं संक्रियाएँ"], ["transpose", "Transpose and symmetric matrices", "परिवर्त एवं सममित आव्यूह"]]),
  m12(4, "Determinants", "सारणिक", [["evaluation", "Evaluation and properties", "मान निकालना एवं गुणधर्म"], ["adjoint", "Adjoint and inverse", "सहखंडज एवं व्युत्क्रम"], ["linear", "Solving linear equations", "रैखिक समीकरण निकाय हल करना"]]),
  m12(5, "Continuity and Differentiability", "सांतत्य तथा अवकलनीयता", [["continuity", "Continuity", "सांतत्य"], ["chain", "Chain rule and implicit differentiation", "शृंखला नियम एवं अव्यक्त फलनों का अवकलन"], ["logarithmic", "Logarithmic and parametric differentiation", "लघुगणकीय एवं प्राचलिक अवकलन"]]),
  m12(6, "Application of Derivatives", "अवकलज के अनुप्रयोग", [["rate", "Rate of change", "परिवर्तन की दर"], ["monotonic", "Increasing and decreasing functions", "वर्धमान एवं ह्रासमान फलन"], ["maxmin", "Maxima and minima", "उच्चिष्ठ एवं निम्निष्ठ"]]),
  m12(7, "Integrals", "समाकलन", [["basic", "Integration as inverse of differentiation", "अवकलन के व्युत्क्रम के रूप में समाकलन"], ["methods", "Methods of integration", "समाकलन की विधियाँ"], ["definite", "Definite integrals", "निश्चित समाकलन"]]),
  m12(8, "Application of Integrals", "समाकलनों के अनुप्रयोग", [["area", "Area under simple curves", "सरल वक्रों के अंतर्गत क्षेत्रफल"], ["between", "Area between two curves", "दो वक्रों के बीच का क्षेत्रफल"]]),
  m12(9, "Differential Equations", "अवकल समीकरण", [["order", "Order and degree", "कोटि एवं घात"], ["separable", "Variable separable method", "चर पृथक्करण विधि"], ["linear", "Linear first-order equations", "रैखिक प्रथम कोटि समीकरण"]]),
  m12(10, "Vector Algebra", "सदिश बीजगणित", [["basics", "Vectors and their components", "सदिश एवं उनके घटक"], ["dot", "Scalar (dot) product", "अदिश गुणनफल"], ["cross", "Vector (cross) product", "सदिश गुणनफल"]]),
  m12(11, "Three Dimensional Geometry", "त्रि-विमीय ज्यामिति", [["direction", "Direction cosines and ratios", "दिक्-कोसाइन एवं दिक्-अनुपात"], ["lines", "Equation of a line", "रेखा का समीकरण"], ["shortest", "Shortest distance between lines", "दो रेखाओं के बीच न्यूनतम दूरी"]]),
  m12(12, "Linear Programming", "रैखिक प्रोग्रामन", [["formulation", "Formulating problems", "समस्या का निरूपण"], ["graphical", "Graphical method", "आलेखीय विधि"]]),
  m12(13, "Probability", "प्रायिकता", [["conditional", "Conditional probability", "सप्रतिबंध प्रायिकता"], ["bayes", "Bayes' theorem", "बेज़-प्रमेय"], ["distribution", "Random variables and binomial distribution", "यादृच्छिक चर एवं द्विपद बंटन"]]),

  b12(1, "Sexual Reproduction in Flowering Plants", "पुष्पी पादपों में लैंगिक प्रजनन", [["structure", "Flower, pollen and ovule", "पुष्प, परागकण एवं बीजांड"], ["pollination", "Pollination and fertilisation", "परागण एवं निषेचन"], ["seed", "Seed and fruit formation", "बीज एवं फल का निर्माण"]]),
  b12(2, "Human Reproduction", "मानव जनन", [["systems", "Male and female reproductive systems", "नर एवं मादा जनन तंत्र"], ["gametogenesis", "Gametogenesis and menstrual cycle", "युग्मकजनन एवं ऋतुस्राव चक्र"], ["fertilisation", "Fertilisation, implantation and pregnancy", "निषेचन, अंतर्रोपण एवं गर्भावस्था"]]),
  b12(3, "Reproductive Health", "जनन स्वास्थ्य", [["contraception", "Contraception", "गर्भनिरोधन"], ["sti", "STIs and infertility", "यौन संचारित रोग एवं बंध्यता"]]),
  b12(4, "Principles of Inheritance and Variation", "वंशागति तथा विविधता के सिद्धांत", [["mendel", "Mendel's laws", "मेंडल के नियम"], ["chromosomal", "Chromosomal theory and linkage", "गुणसूत्रीय सिद्धांत एवं सहलग्नता"], ["disorders", "Genetic disorders", "आनुवंशिक विकार"]]),
  b12(5, "Molecular Basis of Inheritance", "वंशागति के आणविक आधार", [["dna", "DNA structure and replication", "DNA की संरचना एवं प्रतिकृति"], ["transcription", "Transcription and genetic code", "अनुलेखन एवं आनुवंशिक कूट"], ["lac-operon", "Lac operon", "लैक ओपेरॉन"]]),
  b12(6, "Evolution", "विकास", [["origin", "Origin of life and evidence", "जीवन की उत्पत्ति एवं प्रमाण"], ["hardy-weinberg", "Hardy-Weinberg principle", "हार्डी-वाइनबर्ग सिद्धांत"], ["human", "Human evolution", "मानव विकास"]]),
  b12(7, "Human Health and Disease", "मानव स्वास्थ्य तथा रोग", [["pathogens", "Common diseases and pathogens", "सामान्य रोग एवं रोगजनक"], ["immunity", "Immunity and vaccination", "प्रतिरक्षा एवं टीकाकरण"], ["cancer", "Cancer, AIDS and drug abuse", "कैंसर, एड्स एवं नशीले पदार्थों का दुरुपयोग"]]),
  b12(8, "Microbes in Human Welfare", "मानव कल्याण में सूक्ष्मजीव", [["products", "Microbes in household and industry", "घरेलू एवं औद्योगिक उत्पादों में सूक्ष्मजीव"], ["sewage", "Sewage treatment and biogas", "वाहितमल उपचार एवं बायोगैस"]]),
  b12(9, "Biotechnology: Principles and Processes", "जैव प्रौद्योगिकी– सिद्धांत व प्रक्रम", [["tools", "Restriction enzymes and vectors", "प्रतिबंधन एंज़ाइम एवं वाहक"], ["pcr", "PCR and gene cloning", "PCR एवं जीन क्लोनिंग"], ["downstream", "Downstream processing", "अनुप्रवाह प्रसंस्करण"]]),
  b12(10, "Biotechnology and its Applications", "जैव प्रौद्योगिकी एवं उसके उपयोग", [["agriculture", "Applications in agriculture", "कृषि में अनुप्रयोग"], ["medicine", "Applications in medicine", "चिकित्सा में अनुप्रयोग"], ["ethics", "Biosafety and ethics", "जैव सुरक्षा एवं नैतिकता"]]),
  b12(11, "Organisms and Populations", "जीव और समष्टियाँ", [["adaptation", "Adaptations and habitat", "अनुकूलन एवं आवास"], ["population", "Population attributes and growth", "समष्टि के गुण एवं वृद्धि"], ["interactions", "Population interactions", "समष्टि पारस्परिक क्रियाएँ"]]),
  b12(12, "Ecosystem", "पारितंत्र", [["structure", "Structure and function", "संरचना एवं कार्य"], ["energy", "Energy flow and productivity", "ऊर्जा प्रवाह एवं उत्पादकता"], ["cycling", "Nutrient cycling", "पोषक चक्रण"]]),
  b12(13, "Biodiversity and Conservation", "जैव-विविधता एवं संरक्षण", [["patterns", "Patterns of biodiversity", "जैव-विविधता के प्रतिरूप"], ["loss", "Biodiversity loss", "जैव-विविधता की क्षति"], ["conservation", "Conservation", "संरक्षण"]]),
];

const k = (subject: SubjectId, rows: Array<[number, string, string]>) => rows.map(([n, en, hi]) => chapter(subject, 11, n, en, hi));

// Class 11 is chapter-level only in this draft.
const CLASS_11: SyllabusChapter[] = [
  ...k("physics", [[1, "Units and Measurements", "मात्रक और मापन"], [2, "Motion in a Straight Line", "सरल रेखा में गति"], [3, "Motion in a Plane", "समतल में गति"], [4, "Laws of Motion", "गति के नियम"], [5, "Work, Energy and Power", "कार्य, ऊर्जा और शक्ति"], [6, "System of Particles and Rotational Motion", "कणों के निकाय तथा घूर्णी गति"], [7, "Gravitation", "गुरुत्वाकर्षण"], [8, "Mechanical Properties of Solids", "ठोसों के यांत्रिक गुण"], [9, "Mechanical Properties of Fluids", "तरलों के यांत्रिकी गुण"], [10, "Thermal Properties of Matter", "द्रव्य के तापीय गुण"], [11, "Thermodynamics", "ऊष्मागतिकी"], [12, "Kinetic Theory", "अणुगति सिद्धांत"], [13, "Oscillations", "दोलन"], [14, "Waves", "तरंगें"]]),
  ...k("chemistry", [[1, "Some Basic Concepts of Chemistry", "रसायन विज्ञान की कुछ मूल अवधारणाएँ"], [2, "Structure of Atom", "परमाणु की संरचना"], [3, "Classification of Elements and Periodicity in Properties", "तत्वों का वर्गीकरण एवं गुणधर्मों में आवर्तिता"], [4, "Chemical Bonding and Molecular Structure", "रासायनिक आबंधन तथा आण्विक संरचना"], [5, "Thermodynamics", "ऊष्मागतिकी"], [6, "Equilibrium", "साम्यावस्था"], [7, "Redox Reactions", "अपचयोपचय अभिक्रियाएँ"], [8, "Organic Chemistry – Some Basic Principles and Techniques", "कार्बनिक रसायन : कुछ आधारभूत सिद्धांत तथा तकनीकें"], [9, "Hydrocarbons", "हाइड्रोकार्बन"]]),
  ...k("maths", [[1, "Sets", "समुच्चय"], [2, "Relations and Functions", "संबंध एवं फलन"], [3, "Trigonometric Functions", "त्रिकोणमितीय फलन"], [4, "Complex Numbers and Quadratic Equations", "सम्मिश्र संख्याएँ और द्विघातीय समीकरण"], [5, "Linear Inequalities", "रैखिक असमिकाएँ"], [6, "Permutations and Combinations", "क्रमचय और संचय"], [7, "Binomial Theorem", "द्विपद प्रमेय"], [8, "Sequences and Series", "अनुक्रम तथा श्रेणी"], [9, "Straight Lines", "सरल रेखाएँ"], [10, "Conic Sections", "शंकु परिच्छेद"], [11, "Introduction to Three Dimensional Geometry", "त्रिविमीय ज्यामिति का परिचय"], [12, "Limits and Derivatives", "सीमा और अवकलज"], [13, "Statistics", "सांख्यिकी"], [14, "Probability", "प्रायिकता"]]),
  ...k("biology", [[1, "The Living World", "जीव जगत"], [2, "Biological Classification", "जैव जगत का वर्गीकरण"], [3, "Plant Kingdom", "वनस्पति जगत"], [4, "Animal Kingdom", "प्राणि जगत"], [5, "Morphology of Flowering Plants", "पुष्पी पादपों की आकारिकी"], [6, "Anatomy of Flowering Plants", "पुष्पी पादपों का शारीर"], [7, "Structural Organisation in Animals", "प्राणियों में संरचनात्मक संगठन"], [8, "Cell: The Unit of Life", "कोशिका: जीवन की इकाई"], [9, "Biomolecules", "जैव अणु"], [10, "Cell Cycle and Cell Division", "कोशिका चक्र और कोशिका विभाजन"], [11, "Photosynthesis in Higher Plants", "उच्च पादपों में प्रकाश-संश्लेषण"], [12, "Respiration in Plants", "पादप में श्वसन"], [13, "Plant Growth and Development", "पादप वृद्धि एवं परिवर्धन"], [14, "Breathing and Exchange of Gases", "श्वसन और गैसों का विनिमय"], [15, "Body Fluids and Circulation", "शरीर द्रव तथा परिसंचरण"], [16, "Excretory Products and their Elimination", "उत्सर्जी उत्पाद एवं उनका निष्कासन"], [17, "Locomotion and Movement", "गमन एवं संचलन"], [18, "Neural Control and Coordination", "तंत्रिकीय नियंत्रण एवं समन्वय"], [19, "Chemical Coordination and Integration", "रासायनिक समन्वय तथा एकीकरण"]]),
];

/** The seed. The active syllabus normally comes from the database (see src/lib/server/syllabus.ts). */
export const SYLLABUS: SyllabusChapter[] = [...CLASS_11, ...CLASS_12];

interface Active {
  version: string;
  chapters: SyllabusChapter[];
  byId: Map<string, SyllabusChapter>;
}

// Held on globalThis so every server bundle and every client module sees the same dataset.
const store = globalThis as unknown as { __nexusSyllabus?: Active };

function build(version: string, chapters: SyllabusChapter[]): Active {
  return { version, chapters, byId: new Map(chapters.map((c) => [c.id, c])) };
}

/** Swaps in a syllabus version. Called once at load on the client, and by the server loader after an admin publishes. */
export function setActiveSyllabus(version: string, chapters: SyllabusChapter[]): void {
  store.__nexusSyllabus = build(version, chapters);
}

function active(): Active {
  return (store.__nexusSyllabus ??= build(SYLLABUS_VERSION, SYLLABUS));
}

export function activeSyllabusVersion(): string {
  return active().version;
}

export function allChapters(): SyllabusChapter[] {
  return active().chapters;
}

/** Looks up any chapter, including retired ones, so old questions and results still show their names. */
export function getChapter(id: string): SyllabusChapter | undefined {
  return active().byId.get(id);
}

export function topicName(chapter: SyllabusChapter, topicId: string): SyllabusTopic | undefined {
  return chapter.topics.find((t) => t.id === topicId);
}

/** Chapters offered for new tests: retired ones are left out. */
export function chaptersFor(subject: SubjectId, classes: ClassLevel[], tag?: ExamTag): SyllabusChapter[] {
  return active().chapters.filter((c) => !c.retired && c.subject === subject && classes.includes(c.classLevel) && (!tag || c.tags.includes(tag)));
}

/**
 * Content to keep out of generated questions. Draft, NCERT-rationalised: reconcile with the official
 * UPMSP syllabus in Phase 4. Not applied to the UP Board pattern, which may still examine some of it.
 */
export const OUT_OF_SYLLABUS: Partial<Record<SubjectId, string[]>> = {
  physics: ["Communication systems", "Derivations beyond NCERT Class 11-12 level"],
  chemistry: ["Solid state", "Surface chemistry", "p-block elements of Class 12", "General principles of isolation of elements", "Polymers", "Chemistry in everyday life"],
  maths: ["Topics from the Class 11-12 content removed in the NCERT 2023-24 rationalisation"],
  biology: ["Topics from the Class 11-12 content removed in the NCERT 2023-24 rationalisation"],
};
