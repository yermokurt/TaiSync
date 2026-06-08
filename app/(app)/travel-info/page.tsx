'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plane, Hotel, AlertTriangle, Train, Edit2, Save, X, Plus, Trash2, ChevronDown, ChevronRight, Phone, Clock, MapPin, Shield } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import type { FlightData, HotelData, EmergencyData, TransportData, MemberRole } from '@/lib/types'

type Section = 'flights' | 'hotels' | 'emergency' | 'transport'

const SECTIONS: { id: Section; label: string; icon: any; emoji: string }[] = [
  { id: 'flights', label: 'Flights', icon: Plane, emoji: '✈️' },
  { id: 'hotels', label: 'Hotels', icon: Hotel, emoji: '🏨' },
  { id: 'emergency', label: 'Emergency', icon: AlertTriangle, emoji: '🆘' },
  { id: 'transport', label: 'Getting Around', icon: Train, emoji: '🚇' },
]

export default function TravelInfoPage() {
  const [data, setData] = useState<Record<Section, any>>({ flights: null, hotels: null, emergency: null, transport: null })
  const [isLoading, setIsLoading] = useState(true)
  const [tripId, setTripId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<MemberRole>('member')
  const [expandedSection, setExpandedSection] = useState<Section | null>('flights')
  const [editingSection, setEditingSection] = useState<Section | null>(null)
  const [editData, setEditData] = useState<any>(null)
  const supabase = createClient()

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: member } = await supabase.from('trip_members').select('trip_id, role').eq('user_id', user.id).single()
      if (!member) return
      setTripId(member.trip_id)
      setUserId(user.id)
      setUserRole(member.role as MemberRole)

      const { data: travelInfo } = await supabase
        .from('travel_information')
        .select('*')
        .eq('trip_id', member.trip_id)

      const mapped: Record<Section, any> = { flights: null, hotels: null, emergency: null, transport: null }
      travelInfo?.forEach((row: any) => {
        if (row.section in mapped) mapped[row.section as Section] = row.data
      })
      setData(mapped)
      setIsLoading(false)
    }
    init()
  }, [])

  const startEdit = (section: Section) => {
    setEditData(JSON.parse(JSON.stringify(data[section] ?? {})))
    setEditingSection(section)
  }

  const saveEdit = async () => {
    if (!tripId || !editingSection) return
    await supabase.from('travel_information').upsert({
      trip_id: tripId,
      section: editingSection,
      data: editData,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'trip_id,section' })
    setData(prev => ({ ...prev, [editingSection]: editData }))
    setEditingSection(null)
    setEditData(null)
  }

  const isOwner = userRole === 'owner'

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] pb-32">
      {/* Header note */}
      <div className="px-4 pt-4 pb-2">
        <div className="glass-card border-blue-500/20 bg-blue-500/5 p-4 rounded-2xl flex items-center gap-3">
          <Shield size={16} className="text-blue-400 shrink-0" />
          <p className="text-xs text-blue-400 font-semibold leading-relaxed">
            This page is available offline. {isOwner ? 'You can edit all sections.' : 'Contact the trip owner to update.'}
          </p>
        </div>
      </div>

      <div className="px-4 space-y-4">
        {SECTIONS.map(section => {
          const sectionData = data[section.id]
          const isExpanded = expandedSection === section.id
          const isEditing = editingSection === section.id

          return (
            <div key={section.id} className="glass-card border-white/5 dark:border-white/10 overflow-hidden shadow-lg">
              {/* Header */}
              <div
                onClick={() => setExpandedSection(isExpanded ? null : section.id)}
                className="w-full flex items-center justify-between p-4.5 cursor-pointer select-none"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-md shadow-blue-500/10">
                    <section.icon size={20} className="text-white" />
                  </div>
                  <div className="text-left">
                    <p className="font-bold text-slate-800 dark:text-white text-sm">{section.emoji} {section.label}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 font-medium">
                      {sectionData && Object.keys(sectionData).length > 0 ? 'Tap to view details' : 'No information added yet'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isOwner && (
                    <button
                      onClick={(e) => { e.stopPropagation(); startEdit(section.id) }}
                      className="w-8 h-8 rounded-xl bg-white/5 border border-white/5 hover:border-blue-500/20 hover:bg-blue-500/10 text-slate-400 hover:text-blue-400 transition-colors flex items-center justify-center"
                    >
                      <Edit2 size={13} />
                    </button>
                  )}
                  {isExpanded ? <ChevronDown size={18} className="text-slate-400 dark:text-slate-500" /> : <ChevronRight size={18} className="text-slate-400 dark:text-slate-500" />}
                </div>
              </div>

              {/* Content */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="border-t border-white/5"
                  >
                    <div className="p-4.5 pt-3.5">
                      {section.id === 'flights' && (
                        sectionData ? (
                          <FlightsDisplay data={sectionData} />
                        ) : (
                          <div className="p-4 bg-slate-500/5 rounded-2xl border border-white/5 text-xs space-y-2 select-none">
                            <p className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">✈️ Outbound / Return Flights</p>
                            <p className="text-slate-500 dark:text-slate-400 font-semibold leading-relaxed">
                              No flights logged yet. Input your airline and flight numbers (e.g. CI-7, BR-189) to trigger the live trip countdown and airport terminal directions.
                            </p>
                          </div>
                        )
                      )}
                      {section.id === 'hotels' && (
                        sectionData?.hotels?.length ? (
                          <HotelsDisplay data={sectionData} />
                        ) : (
                          <div className="p-4 bg-slate-500/5 rounded-2xl border border-white/5 text-xs space-y-2 select-none">
                            <p className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">🏨 Accommodations</p>
                            <p className="text-slate-500 dark:text-slate-400 font-semibold leading-relaxed">
                              No hotel logs found. We recommend staying near Taipei Main Station or Ximending for quick access to the MRT and Airport Express lines.
                            </p>
                          </div>
                        )
                      )}
                      {section.id === 'emergency' && (
                        <EmergencyDisplay data={sectionData || {}} />
                      )}
                      {section.id === 'transport' && (
                        <TransportDisplay data={sectionData || {
                          easyCard: { notes: 'EasyCards are standard contactless smartcards used for public transport in Taiwan (MRT, City Buses, TRA Railway, YouBike). Purchase one at any MRT station or convenience store (deposit NT$100, cash only top-up).' },
                          airportTransfer: { notes: 'The Airport MRT Express Train (purple) takes 39 minutes to Taipei Main Station. Commuter trains (blue) take 53 minutes. Buses and taxis are also available 24/7.' },
                          mrt: { notes: 'Taipei MRT operates from 6:00 AM to midnight. Standard fares range from NT$20 to NT$65. Keep right on escalators, and no food or drinks are allowed past the yellow lines.' }
                        }} />
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>

      {/* Edit Modal */}
      <AnimatePresence>
        {editingSection && editData && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 350, damping: 38 }}
              className="bottom-sheet glass-panel fixed inset-x-0 bottom-0 z-50"
            >
              <div className="bottom-sheet-handle" />
              <div className="px-5 pb-8 max-h-[85dvh] overflow-y-auto">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-lg font-black text-slate-800 dark:text-white">
                    Edit {SECTIONS.find(s => s.id === editingSection)?.label}
                  </h2>
                  <button onClick={() => { setEditingSection(null); setEditData(null) }} className="w-9 h-9 rounded-full bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center text-slate-400 transition-colors"><X size={18} /></button>
                </div>

                {editingSection === 'flights' && (
                  <FlightsEditor data={editData} onChange={setEditData} />
                )}
                {editingSection === 'hotels' && (
                  <HotelsEditor data={editData} onChange={setEditData} />
                )}
                {editingSection === 'emergency' && (
                  <EmergencyEditor data={editData} onChange={setEditData} />
                )}
                {editingSection === 'transport' && (
                  <TransportEditor data={editData} onChange={setEditData} />
                )}

                <button onClick={saveEdit} className="w-full py-4 rounded-2xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 hover:shadow-blue-500/35 transition-all mt-6 flex items-center justify-center gap-2">
                  <Save size={16} /> Save Changes
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}

// ============================================================
// Display Components
// ============================================================

function InfoRow({ label, value, icon: Icon }: { label: string; value: string; icon?: any }) {
  if (!value) return null
  return (
    <div className="flex items-start gap-2.5 py-2.5 border-b border-white/5 last:border-0">
      {Icon && <Icon size={14} className="text-slate-400 dark:text-slate-500 mt-0.5 shrink-0" />}
      <div className="min-w-0">
        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">{label}</p>
        <p className="text-sm text-slate-800 dark:text-slate-100 font-bold mt-0.5 leading-relaxed">{value}</p>
      </div>
    </div>
  )
}

function FlightsDisplay({ data }: { data: FlightData }) {
  const { outbound, return: ret } = data
  return (
    <div className="space-y-4">
      {[{ label: '✈️ Outbound Flight', flight: outbound }, { label: '🔄 Return Flight', flight: ret }].map(({ label, flight }) => (
        flight && (
          <div key={label}>
            <p className="text-xs font-black text-blue-400 mb-2">{label}</p>
            <div className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 space-y-1">
              <InfoRow label="Airline" value={flight.airline} />
              <InfoRow label="Flight No." value={flight.flightNumber} />
              <InfoRow label="Departure" value={`${flight.departureAirport} → ${flight.arrivalAirport}`} icon={Plane} />
              <InfoRow label="Time" value={`${flight.departureTime} → ${flight.arrivalTime}`} icon={Clock} />
              <InfoRow label="Terminal" value={flight.terminal} />
            </div>
          </div>
        )
      ))}
    </div>
  )
}

function HotelsDisplay({ data }: { data: HotelData }) {
  if (!data.hotels?.length) return <p className="text-slate-500 dark:text-slate-400 text-xs text-center py-4">No hotels added.</p>
  return (
    <div className="space-y-4">
      {data.hotels.map((hotel: any, i: number) => (
        <div key={i} className="bg-slate-500/5 border border-white/5 rounded-2xl p-4">
          <p className="font-bold text-slate-800 dark:text-white text-sm mb-3">🏨 {hotel.name}</p>
          <InfoRow label="Address" value={hotel.address} icon={MapPin} />
          <InfoRow label="Check-in / Check-out" value={hotel.checkIn && hotel.checkOut ? `${hotel.checkIn} / ${hotel.checkOut}` : ''} icon={Clock} />
          <InfoRow label="Contact" value={hotel.contactNumber} icon={Phone} />
          {hotel.googleMapsUrl && (
            <a href={hotel.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 text-xs font-bold flex items-center gap-1.5 mt-3 self-start">
              <MapPin size={13} /> View on Maps
            </a>
          )}
        </div>
      ))}
    </div>
  )
}

function EmergencyDisplay({ data }: { data: EmergencyData }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-black text-rose-500 mb-2">🆘 Taiwan Emergency Numbers</p>
        <div className="bg-rose-500/5 border border-rose-500/10 rounded-2xl p-4 space-y-1">
          <InfoRow label="Police" value={data.taiwan?.police ?? '110'} icon={Phone} />
          <InfoRow label="Fire / Ambulance" value={data.taiwan?.ambulance ?? '119'} icon={Phone} />
          <InfoRow label="Tourist Hotline" value={data.taiwan?.tourist_hotline ?? '0800-011-765'} icon={Phone} />
        </div>
      </div>
      {data.embassy?.name && (
        <div>
          <p className="text-xs font-black text-slate-700 dark:text-slate-300 mb-2">🏛️ Embassy</p>
          <div className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 space-y-1">
            <InfoRow label="Embassy" value={data.embassy.name} />
            <InfoRow label="Address" value={data.embassy.address} icon={MapPin} />
            <InfoRow label="Phone" value={data.embassy.phone} icon={Phone} />
            <InfoRow label="Hours" value={data.embassy.hours} icon={Clock} />
          </div>
        </div>
      )}
      {data.personalContacts?.length > 0 && (
        <div>
          <p className="text-xs font-black text-slate-700 dark:text-slate-300 mb-2">👥 Emergency Contacts</p>
          <div className="space-y-3">
            {data.personalContacts.map((c: any, i: number) => (
              <div key={i} className="bg-slate-500/5 border border-white/5 rounded-2xl p-4">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{c.name}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 font-medium mt-0.5">{c.relationship}</p>
                <p className="text-sm text-blue-400 font-bold mt-2 flex items-center gap-1.5">
                  <Phone size={12} /> {c.phone}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function TransportDisplay({ data }: { data: TransportData }) {
  return (
    <div className="space-y-4">
      {[
        { label: '🎴 EasyCard', info: data.easyCard },
        { label: '🚌 Airport Transfer', info: data.airportTransfer },
        { label: '🚇 MRT Tips', info: data.mrt },
      ].map(({ label, info }) => {
        const inf = info as any
        return inf && (inf.notes || inf.tips) && (
          <div key={label} className="bg-slate-500/5 border border-white/5 rounded-2xl p-4">
            <p className="text-xs font-black text-blue-400 mb-2.5">{label}</p>
            {(inf.notes || inf.tips) && <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed font-medium">{inf.notes || inf.tips}</p>}
            {inf.options?.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {inf.options.map((opt: string, i: number) => (
                  <li key={i} className="text-xs text-slate-500 dark:text-slate-400 font-semibold flex items-start gap-2">
                    <span className="text-blue-400 shrink-0">•</span>
                    <span>{opt}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ============================================================
// Editor Components (simplified form editors)
// ============================================================

function FlightField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1.5">{label}</label>
      <input value={value ?? ''} onChange={e => onChange(e.target.value)} className="input-base" placeholder={label} />
    </div>
  )
}

function FlightsEditor({ data, onChange }: { data: any; onChange: (d: any) => void }) {
  const update = (section: 'outbound' | 'return', field: string, value: string) => {
    onChange({ ...data, [section]: { ...(data[section] ?? {}), [field]: value } })
  }
  return (
    <div className="space-y-6">
      {(['outbound', 'return'] as const).map(section => (
        <div key={section} className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 space-y-3">
          <p className="text-sm font-black text-slate-800 dark:text-white mb-2">{section === 'outbound' ? '✈️ Outbound' : '🔄 Return'} Flight</p>
          <div className="space-y-3">
            {['airline', 'flightNumber', 'departureAirport', 'arrivalAirport', 'departureTime', 'arrivalTime', 'terminal'].map(field => (
              <FlightField key={field} label={field.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())} value={data[section]?.[field] ?? ''} onChange={v => update(section, field, v)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function HotelsEditor({ data, onChange }: { data: any; onChange: (d: any) => void }) {
  const hotels: any[] = data.hotels ?? []
  const addHotel = () => onChange({ ...data, hotels: [...hotels, { name: '', address: '', checkIn: '', checkOut: '', contactNumber: '', googleMapsUrl: '' }] })
  const removeHotel = (i: number) => onChange({ ...data, hotels: hotels.filter((_: any, idx: number) => idx !== i) })
  const updateHotel = (i: number, field: string, value: string) => {
    const updated = hotels.map((h: any, idx: number) => idx === i ? { ...h, [field]: value } : h)
    onChange({ ...data, hotels: updated })
  }

  return (
    <div className="space-y-4">
      {hotels.map((hotel: any, i: number) => (
        <div key={i} className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-black text-slate-800 dark:text-white">Hotel {i + 1}</p>
            <button onClick={() => removeHotel(i)} className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center hover:bg-rose-500/20 transition-colors"><Trash2 size={14} /></button>
          </div>
          {['name', 'address', 'checkIn', 'checkOut', 'contactNumber', 'googleMapsUrl'].map(field => (
            <div key={field}>
              <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">{field.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())}</label>
              <input value={hotel[field] ?? ''} onChange={e => updateHotel(i, field, e.target.value)} className="input-base" />
            </div>
          ))}
        </div>
      ))}
      <button onClick={addHotel} className="w-full py-3.5 rounded-2xl border-2 border-dashed border-white/10 text-blue-400 font-bold text-xs hover:border-blue-500/30 hover:bg-blue-500/5 flex items-center justify-center gap-2 transition-all">
        <Plus size={16} /> Add Hotel
      </button>
    </div>
  )
}

function EmergencyEditor({ data, onChange }: { data: any; onChange: (d: any) => void }) {
  const update = (path: string[], value: string) => {
    const newData = JSON.parse(JSON.stringify(data))
    let obj = newData
    for (let i = 0; i < path.length - 1; i++) obj = obj[path[i]] = obj[path[i]] ?? {}
    obj[path[path.length - 1]] = value
    onChange(newData)
  }
  const contacts: any[] = data.personalContacts ?? []
  const addContact = () => onChange({ ...data, personalContacts: [...contacts, { name: '', phone: '', relationship: '' }] })
  const removeContact = (i: number) => onChange({ ...data, personalContacts: contacts.filter((_: any, idx: number) => idx !== i) })
  const updateContact = (i: number, field: string, value: string) => {
    const updated = contacts.map((c: any, idx: number) => idx === i ? { ...c, [field]: value } : c)
    onChange({ ...data, personalContacts: updated })
  }

  return (
    <div className="space-y-5">
      <div className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 space-y-3">
        <p className="text-sm font-black text-slate-800 dark:text-white mb-2">🆘 Taiwan Numbers</p>
        {['police', 'fire', 'ambulance', 'tourist_hotline'].map(field => (
          <div key={field}>
            <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">{field.replace('_', ' ').replace(/^./, s => s.toUpperCase())}</label>
            <input value={data.taiwan?.[field] ?? ''} onChange={e => update(['taiwan', field], e.target.value)} className="input-base" />
          </div>
        ))}
      </div>
      <div className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 space-y-3">
        <p className="text-sm font-black text-slate-800 dark:text-white mb-2">🏛️ Embassy</p>
        {['name', 'address', 'phone', 'hours'].map(field => (
          <div key={field}>
            <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">{field.replace(/^./, s => s.toUpperCase())}</label>
            <input value={data.embassy?.[field] ?? ''} onChange={e => update(['embassy', field], e.target.value)} className="input-base" />
          </div>
        ))}
      </div>
      <div className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 space-y-3">
        <p className="text-sm font-black text-slate-800 dark:text-white mb-2">👥 Emergency Contacts</p>
        <div className="space-y-3">
          {contacts.map((c: any, i: number) => (
            <div key={i} className="border border-white/5 bg-white/5 rounded-2xl p-4 space-y-3 relative">
              <div className="flex justify-between items-center mb-1">
                <p className="text-xs font-bold text-slate-400">Contact {i + 1}</p>
                <button onClick={() => removeContact(i)} className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center hover:bg-rose-500/20 transition-colors"><Trash2 size={13} /></button>
              </div>
              {['name', 'phone', 'relationship'].map(f => (
                <input key={f} value={c[f] ?? ''} onChange={e => updateContact(i, f, e.target.value)} placeholder={f.replace(/^./, s => s.toUpperCase())} className="input-base" />
              ))}
            </div>
          ))}
        </div>
        <button onClick={addContact} className="w-full py-3.5 rounded-2xl border-2 border-dashed border-white/10 text-blue-400 font-bold text-xs hover:border-blue-500/30 hover:bg-blue-500/5 flex items-center justify-center gap-2 transition-all mt-3">
          <Plus size={16} /> Add Contact
        </button>
      </div>
    </div>
  )
}

function TransportEditor({ data, onChange }: { data: any; onChange: (d: any) => void }) {
  const update = (section: string, field: string, value: string) => {
    onChange({ ...data, [section]: { ...(data[section] ?? {}), [field]: value } })
  }
  return (
    <div className="space-y-4">
      {[
        { key: 'easyCard', label: '🎴 EasyCard', fields: ['notes', 'tips'] },
        { key: 'airportTransfer', label: '🚌 Airport Transfer', fields: ['notes'] },
        { key: 'mrt', label: '🚇 MRT Tips', fields: ['notes'] },
      ].map(({ key, label, fields }) => (
        <div key={key} className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 space-y-3">
          <p className="text-sm font-black text-slate-800 dark:text-white">{label}</p>
          {fields.map(field => (
            <div key={field}>
              <textarea
                value={data[key]?.[field] ?? ''}
                onChange={e => update(key, field, e.target.value)}
                placeholder={`${label} ${field}...`}
                rows={3}
                className="input-base resize-none"
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
