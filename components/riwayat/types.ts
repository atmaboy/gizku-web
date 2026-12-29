export type Dish = { name: string; portion: string; calories: number; protein: number; carbs: number; fat: number }

export type Meal = {
  id: string
  dishNames: string[]
  totalCalories: number
  totalProtein: string
  totalCarbs: string
  totalFat: string
  imageUrl?: string | null
  loggedAt: string
  source?: string
  rawAnalysis?: {
    dishes: Dish[]
    healthScore?: number
    assessment?: string
    assessmentEn?: string
  }
}

/** GET /api/history?action=day */
export type DayHistory = {
  date: string
  meals: Meal[]
  summary: { totalCalories: number; totalProtein: number; totalCarbs: number; totalFat: number }
  targetKcal: number | null
  week: { date: string; logged: boolean }[]
}

/** GET /api/history?action=days: paging per tanggal. */
export type DaysHistory = {
  days: { date: string; count: number; totalCalories: number; meals: Meal[] }[]
  page: number
  totalPages: number
}
