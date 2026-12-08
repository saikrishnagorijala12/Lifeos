export type ID = string

export type Status = 'pending' | 'completed' | 'partial' | 'skipped' | 'missed'
/** exercise and sleep categories feed the fitness and sleep stats */
export type CategoryKind = 'general' | 'exercise' | 'sleep'

export interface Category { id: ID; name: string; color: string; kind: CategoryKind; archived?: boolean }

export interface Activity {
  id: ID
  date: string // YYYY-MM-DD, the day it is planned/started on
  name: string
  categoryId?: ID
  plannedStart?: string // HH:MM; end earlier than start = crosses midnight
  plannedEnd?: string
  actualName?: string
  actualStart?: string
  actualEnd?: string
  durationMin?: number // actual duration when no actual times were given
  status: Status
  priority?: 'low' | 'medium' | 'high'
  description?: string
  notes?: string
  tags?: string[]
  distanceKm?: number
  steps?: number
  caloriesBurned?: number // always an estimate
  intensity?: 'low' | 'moderate' | 'high'
}

export const MEALS = ['breakfast', 'morning-snack', 'lunch', 'evening-snack', 'dinner', 'late-night-snack', 'other'] as const
export type Meal = (typeof MEALS)[number]
export const DRINKS = ['Tea', 'Coffee', 'Milk', 'Juice', 'Soft drink', 'Buttermilk', 'Coconut water', 'Other'] as const
/** Names people log cool drinks under; these are typed "Soft drink" even when logged as food, so drink goals count them. */
export const SOFT_DRINK = /\b(?:(?:cool|cold|soft)\s?drinks?|coolings?|coke|(?:coca[\s-]?)?cola|pepsi|sprite|fanta|thums\s?up|limca|mountain\s?dew|7\s?up|mirinda|maaza|frooti|red\s?bull|sting)\b/i

export interface Nutrients { calories?: number; protein?: number; carbs?: number; fat?: number; fiber?: number }
export interface FoodEntry extends Nutrients {
  id: ID; date: string; time?: string; name: string; meal: Meal
  drink?: string // beverage type; set only for drinks
  quantity?: number; unit?: string; estimated?: boolean; notes?: string
}
export interface FoodItem extends Nutrients {
  id: ID; name: string; drink?: string; quantity?: number; unit?: string; estimated?: boolean; favorite?: boolean
}

export interface WaterEntry { id: ID; date: string; time: string; ml: number }
export interface WeightEntry { id: ID; date: string; time?: string; kg: number; notes?: string }

export type MetricType = 'number' | 'quantity' | 'duration' | 'boolean' | 'text'
export interface Metric {
  id: ID; name: string; description?: string; category: string; type: MetricType
  unit?: string; target?: number; frequency: 'daily' | 'weekly' | 'monthly'; active: boolean
}
export interface MetricEntry { id: ID; metricId: ID; date: string; time?: string; value: number | string | boolean; notes?: string }

/** water | calories | protein | weight | exerciseDays | category:<id> | metric:<id> */
export type GoalSource = string
export interface Goal {
  id: ID; name: string; category: string; source: GoalSource
  target: number // weight goals store kg
  unit: string
  frequency: 'daily' | 'weekly' | 'monthly' | 'long-term'
  direction: 'atLeast' | 'atMost'
  startDate: string; endDate?: string
  status: 'active' | 'paused' | 'archived'
}

/** Browser profiles from before accounts existed; read only to move their data into an account. */
export interface User { id: ID; name: string }
export interface Users { active: ID; list: User[] }

export interface Settings { theme: 'system' | 'light' | 'dark'; weightUnit: 'kg' | 'lb'; startWeightKg?: number }

export interface DB {
  version: number
  settings: Settings
  categories: Category[]
  activities: Activity[]
  foods: FoodEntry[]
  foodItems: FoodItem[]
  water: WaterEntry[]
  weights: WeightEntry[]
  metrics: Metric[]
  metricEntries: MetricEntry[]
  goals: Goal[]
}
export type Coll = Exclude<keyof DB, 'version' | 'settings'>
