import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"

export const { handlers, signIn, signOut, auth } = NextAuth({
    providers: [
        Credentials({
            credentials: {
                username: { label: "Username", type: "text" },
                password: { label: "Password", type: "password" },
            },
            authorize: async (credentials) => {
                if (!credentials?.username || !credentials?.password) return null

                try {
                    // In a real production scenario, use an env var for the API URL
                    const res = await fetch("http://localhost:5000/api/auth/login", {
                        method: "POST",
                        body: JSON.stringify({
                            username: credentials.username,
                            password: credentials.password,
                        }),
                        headers: { "Content-Type": "application/json" },
                    })

                    if (!res.ok) return null

                    const data = await res.json()
                    if (data && data.user) {
                        // Return the user object expected by NextAuth
                        // Map backend response matching your User object structure
                        return {
                            id: data.user.id,
                            name: data.user.username, // NextAuth uses 'name'
                            username: data.user.username,
                            targetBackupFolder: data.user.targetBackupFolder
                        }
                    }
                    return null
                } catch (e) {
                    console.error("Auth error:", e)
                    return null
                }
            },
        }),
    ],
    pages: {
        signIn: "/login",
    },
    callbacks: {
        jwt({ token, user, trigger, session }) {
            if (user) {
                token.id = user.id
                token.username = user.username
                token.targetBackupFolder = user.targetBackupFolder
            }
            if (trigger === "update" && session?.user) {
                // Merge updated session user data into token
                // We specifically want targetBackupFolder to be updated
                if (session.user.targetBackupFolder) {
                    token.targetBackupFolder = session.user.targetBackupFolder
                }
            }
            return token
        },
        session({ session, token }) {
            if (token && session.user) {
                session.user.id = token.id as string
                session.user.username = token.username as string
                session.user.targetBackupFolder = token.targetBackupFolder as string
            }
            return session
        }
    }
})
