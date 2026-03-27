import LoginPageComponent from "@/components/auth/LoginPage";
import DashboardComponent from "@/components/home/DashboardComponent";
import { getSession } from "@/lib/session";

export default async function Home() {
    const session = await getSession()

    if (!session) {
        return <LoginPageComponent />
    }

    return (
        <DashboardComponent
            user={{
                userId: session.userId,
                email: session.email,
                name: session.name,
                picture: session.picture,
            }}
        />
    )
}
