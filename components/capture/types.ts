export type Dish = {
  name: string
  portion: string
  calories: number
  protein: number
  carbs: number
  fat: number
}

export type AnalysisResult = {
  dishes: Dish[]
  total: { calories: number; protein: number; carbs: number; fat: number }
  notes: string
  notesEn?: string
  healthScore?: number
  assessment?: string
  assessmentEn?: string
  /** camera_photo | screenshot | screen_photo | printed_image */
  imageSource?: string
  imageSourceReason?: string
}
