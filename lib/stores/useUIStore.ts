'use client'

import { create } from 'zustand'

interface UIState {
  isAddPlaceOpen: boolean
  isAddExpenseOpen: boolean
  isAddActivityOpen: boolean
  isAddNoteOpen: boolean
  isCreateMeetupOpen: boolean
  
  openAddPlace: () => void
  closeAddPlace: () => void
  openAddExpense: () => void
  closeAddExpense: () => void
  openAddActivity: () => void
  closeAddActivity: () => void
  openAddNote: () => void
  closeAddNote: () => void
  openCreateMeetup: () => void
  closeCreateMeetup: () => void
}

export const useUIStore = create<UIState>((set) => ({
  isAddPlaceOpen: false,
  isAddExpenseOpen: false,
  isAddActivityOpen: false,
  isAddNoteOpen: false,
  isCreateMeetupOpen: false,

  openAddPlace: () => set({ isAddPlaceOpen: true }),
  closeAddPlace: () => set({ isAddPlaceOpen: false }),
  openAddExpense: () => set({ isAddExpenseOpen: true }),
  closeAddExpense: () => set({ isAddExpenseOpen: false }),
  openAddActivity: () => set({ isAddActivityOpen: true }),
  closeAddActivity: () => set({ isAddActivityOpen: false }),
  openAddNote: () => set({ isAddNoteOpen: true }),
  closeAddNote: () => set({ isAddNoteOpen: false }),
  openCreateMeetup: () => set({ isCreateMeetupOpen: true }),
  closeCreateMeetup: () => set({ isCreateMeetupOpen: false }),
}))
