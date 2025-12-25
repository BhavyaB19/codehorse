import { Button } from "@/components/ui/button"
import LoginUI from "@/module/auth/components/login-ui"
import { requireUnAuth } from "@/module/auth/utils/auth-utils"

const LoginPage = async () => {
    await requireUnAuth()

  return (
    <div>
        <LoginUI></LoginUI>
    </div>
  )
}

export default LoginPage
