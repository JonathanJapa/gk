import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { randomUUID } from 'crypto'
import { join } from 'path'
import bcrypt from 'bcryptjs'

export interface User {
  id: string
  username: string
  passwordHash: string
  createdAt: string
}

const DATA_DIR = join(process.cwd(), 'data')
const USERS_FILE = join(DATA_DIR, 'users.json')

function readUsers(): User[] {
  try {
    return JSON.parse(readFileSync(USERS_FILE, 'utf8')) as User[]
  } catch {
    return []
  }
}

function writeUsers(users: User[]): void {
  mkdirSync(DATA_DIR, { recursive: true })
  writeFileSync(USERS_FILE, JSON.stringify(users, null, 2))
}

export function findUser(username: string): User | undefined {
  return readUsers().find(u => u.username === username)
}

export function findUserById(id: string): User | undefined {
  return readUsers().find(u => u.id === id)
}

export function countUsers(): number {
  return readUsers().length
}

export function createUser(username: string, password: string): User {
  const users = readUsers()
  if (users.find(u => u.username === username)) {
    throw new Error('Nome de usuário já está em uso.')
  }
  const user: User = {
    id: randomUUID(),
    username,
    passwordHash: bcrypt.hashSync(password, 10),
    createdAt: new Date().toISOString(),
  }
  writeUsers([...users, user])
  return user
}

export function verifyPassword(user: User, password: string): boolean {
  return bcrypt.compareSync(password, user.passwordHash)
}
