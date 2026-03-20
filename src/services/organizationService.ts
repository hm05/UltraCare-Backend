
// Default report templates that are seeded when an organization is created
export const DEFAULT_REPORT_TEMPLATES: Record<string, string> = {
  "Sonography": `ULTRASONOGRAPHY OF ABDOMEN (TA/TVS)

LIVER: is normal in size and parenchymal echotexture. No evidence of focal lesion. HBR and portal radicals are normal. Portal vein and CBD appears normal.

GALL BLADDER: is partially distended, under vision appears normal.

SPLEEN: appears normal in size and parenchymal echotexture. No evidence of focal lesion.

PANCREAS: under vision appears normal.

BOTH KIDNEYS: Rt kidney measures: __ x __ mm, Lt kidney measures: __ x __ mm. Cortical echotexture is normal. No evidence of calculi or hydronephrosis.

URINARY BLADDER: under vision appears normal.

UTERUS: is normal in size and echotexture. Endometrial thickness: __ mm.

BOTH OVARIES: appear normal.

NO FREE FLUID IN PERITONEAL CAVITY.

IMPRESSION:
`,

  "Obs. Sonography": `OBSTETRIC ULTRASONOGRAPHY

SINGLE LIVE INTRAUTERINE PREGNANCY IS SEEN.

FETAL PRESENTATION: Cephalic / Breech / Transverse
FETAL HEART: Regular cardiac activity seen. FHR: __ bpm.
FETAL MOVEMENTS: Present.

BIOMETRY:
  BPD: __ mm (__ weeks __ days)
  HC: __ mm (__ weeks __ days)
  AC: __ mm (__ weeks __ days)
  FL: __ mm (__ weeks __ days)
  EFW: __ grams

PLACENTA: Located at __ position, Grade __. 
AMNIOTIC FLUID: Adequate. AFI: __ cm.
CORD: Three vessel cord seen.

CERVIX: Appears normal. Cervical length: __ mm.

IMPRESSION:
  Single live intrauterine pregnancy of approximately __ weeks __ days.
  EDD: __/__/____
`,

  "X-Ray": `X-RAY REPORT

REGION: __
VIEW: AP / PA / Lateral

FINDINGS:
  Bones: Appear normal in alignment and density. No evidence of fracture or dislocation.
  Joint spaces: Appear normal and well maintained.
  Soft tissues: Appear normal.
  
  (For Chest X-Ray):
  Heart: Normal in size and configuration. CTR is within normal limits.
  Lungs: Both lung fields appear clear. No evidence of consolidation, effusion, or pneumothorax.
  Mediastinum: Appears normal. Trachea is central.
  Diaphragm: Both domes appear normal.
  Costophrenic angles: Clear bilaterally.

IMPRESSION:
`,

  "C.T.": `CT SCAN REPORT

REGION: __
TECHNIQUE: Non-contrast / Contrast enhanced CT scan of __ region.
CONTRAST: __ mL of non-ionic iodinated contrast administered IV (if applicable).

FINDINGS:

  BRAIN (if applicable):
  Grey-white matter differentiation is normal. No evidence of intra or extra-axial hemorrhage. Ventricular system is normal in size and configuration. Midline structures are normal. No mass effect or shift.

  CHEST (if applicable):
  Lung parenchyma appears normal. No consolidation, ground glass opacity, or mass lesion. Mediastinal structures appear normal. No significant lymphadenopathy.

  ABDOMEN (if applicable):
  Liver, Spleen, Pancreas, Both kidneys appear normal. No mass lesion or collection noted. Bowel loops appear normal.

IMPRESSION:
`,

  "M.R.I.": `MRI REPORT

REGION: __
TECHNIQUE: MRI of __ region was performed using T1W, T2W, FLAIR, DWI sequences in axial, sagittal, and coronal planes.
CONTRAST: __ (if applicable)

FINDINGS:

  BRAIN (if applicable):
  Grey-white matter differentiation is normal. No abnormal signal intensity lesion noted. Ventricular system is normal. Midline structures are normal. No diffusion restriction. Posterior fossa structures appear normal.

  SPINE (if applicable):
  Vertebral bodies show normal alignment and signal intensity. Intervertebral discs show normal signal and height. Spinal cord shows normal signal intensity. No evidence of disc herniation or canal stenosis.

  JOINT (if applicable):
  Ligaments appear intact. Menisci show normal signal intensity and morphology. Articular cartilage appears normal. No joint effusion. Surrounding soft tissues appear normal.

IMPRESSION:
`,
};