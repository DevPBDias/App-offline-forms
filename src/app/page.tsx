import { AuthGuard } from "@/features/auth/auth-guard";
import { HomeScreen } from "@/features/home/home-screen";

export default function HomePage() {
  return (
    <AuthGuard>
      <HomeScreen />
    </AuthGuard>
  );
}
