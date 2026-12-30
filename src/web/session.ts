import { createContext, useContext } from 'react'
import type { Role } from '../domain/types'

export interface Me { id: string; name: string; email: string; role: Role; store: string }
export const SessionContext = createContext<Me>(null as never)
export const useMe = () => useContext(SessionContext)
