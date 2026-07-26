import { createContext, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from '../hooks/useAuth'

export const SocketContext = createContext(null)

export const SocketProvider = ({ children }) => {
  const { user }  = useAuth()
  const socketRef = useRef(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!user || !window.__accessToken) return

    socketRef.current = io(import.meta.env.VITE_SOCKET_URL, {
      auth:                { token: window.__accessToken },
      transports:          ['websocket'],
      reconnectionAttempts: 5,
      reconnectionDelay:   1000,
    })

    socketRef.current.on('connect',       () => setConnected(true))
    socketRef.current.on('disconnect',    () => setConnected(false))
    socketRef.current.on('connect_error', (err) => console.warn('Socket:', err.message))

    return () => {
      socketRef.current?.disconnect()
      socketRef.current = null
    }
  }, [user])

  return (
    <SocketContext.Provider value={{ socket: socketRef.current, connected }}>
      {children}
    </SocketContext.Provider>
  )
}