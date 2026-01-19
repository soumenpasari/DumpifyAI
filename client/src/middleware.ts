import { auth } from "@/auth"

export default auth((req) => {
    const isLoggedIn = !!req.auth
    const isOnAuthPage = req.nextUrl.pathname.startsWith('/login') || req.nextUrl.pathname.startsWith('/register')
    const isOnWelcomePage = req.nextUrl.pathname.startsWith('/welcome')

    if (isLoggedIn) {
        if (isOnAuthPage) {
            return Response.redirect(new URL('/', req.nextUrl))
        }

        const user = req.auth?.user as any
        if (!user?.targetBackupFolder && !isOnWelcomePage) {
            return Response.redirect(new URL('/welcome', req.nextUrl))
        }

        if (user?.targetBackupFolder && isOnWelcomePage) {
            return Response.redirect(new URL('/', req.nextUrl))
        }
    }

    if (!isLoggedIn && !isOnAuthPage && !isOnWelcomePage) {
        return Response.redirect(new URL('/login', req.nextUrl))
    }
})

export const config = {
    matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
