import { Button } from "@/components/ui/button"
import Logout from "@/module/auth/components/logout"
import { requireAuth } from "@/module/auth/utils/auth-utils"

export default async function Home() {
  await requireAuth()

  return (
    <div className="flex h-screen flex-col items-center justify-center">
      <Logout>
        <Button>Logout</Button>
      </Logout>
    </div>
  )
}
