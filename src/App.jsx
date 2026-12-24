import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { LibrariesProvider } from "./context/LibrariesContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { FamilyProvider, useFamily } from "./context/FamilyContext";
import { isTrialExpired } from "./util/plan";
import SaveErrorToast from "./components/shared/SaveErrorToast";
import { SIGNUPS_OPEN } from "./util/signups";

// Route-level code-splitting: each screen ships in its own chunk so the first
// load only downloads what's needed for the landing page. Vite/Rollup handles
// shared deps (Button, Background, RainbowTitle, etc.) by hoisting them into
// a common chunk automatically.
const Landing            = lazy(() => import("./components/auth/Landing"));
const CreateAccount      = lazy(() => import("./components/auth/CreateAccount"));
const SignupsPaused      = lazy(() => import("./components/auth/SignupsPaused"));
const Login              = lazy(() => import("./components/auth/Login"));
const ForgotPin          = lazy(() => import("./components/auth/ForgotPin"));
const AuthAction         = lazy(() => import("./components/auth/AuthAction"));
const VerifyEmailScreen  = lazy(() => import("./components/auth/VerifyEmailScreen"));
const TrialExpiredScreen = lazy(() => import("./components/auth/TrialExpiredScreen"));
const FamilyDashboard    = lazy(() => import("./components/parent/FamilyDashboard"));
const KidDashboard       = lazy(() => import("./components/kid/KidDashboard"));
const KidDetail          = lazy(() => import("./components/parent/KidDetail"));
const KidLogin           = lazy(() => import("./components/kid/KidLogin"));

function LoadingFallback() {
  return (
    <div className="page-center">
      <div style={{ color: "white", fontSize: "1.2rem", fontWeight: 700 }}>Loading…</div>
    </div>
  );
}

function RoleGuard({ allow, children }) {
  const { session, user } = useAuth();
  const { family } = useFamily();
  if (!session) return <Navigate to="/" replace />;
  if (!allow.includes(session.role)) {
    return <Navigate to={session.role === "kid" ? "/kid" : "/family"} replace />;
  }
  // Hard gate: parent must verify their email before reaching any app screens.
  // Kids are PIN-authenticated (no Firebase auth user), so this only applies
  // to parents. Verification emails ship via Resend, which is reliable enough
  // to enforce this gate everywhere (was localhost-bypassed during the period
  // when delivery was broken).
  if (session.role === "parent" && user && user.emailVerified === false) {
    return <VerifyEmailScreen />;
  }
  // Trial-expired paywall: parent has run past the 14-day free trial without
  // upgrading. Tester families and Pro families are exempt (handled inside
  // isTrialExpired). Family doc is required to evaluate — render nothing
  // momentarily during initial load so we don't flash the paywall.
  if (session.role === "parent" && family && isTrialExpired(family)) {
    return <TrialExpiredScreen />;
  }
  return children;
}

function AppRoutes() {
  const { loading } = useAuth();

  if (loading) return <LoadingFallback />;

  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/create" element={SIGNUPS_OPEN ? <CreateAccount /> : <SignupsPaused />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-pin" element={<ForgotPin />} />
        <Route path="/auth-action" element={<AuthAction />} />
        <Route path="/family" element={<RoleGuard allow={["parent"]}><FamilyDashboard /></RoleGuard>} />
        <Route path="/kid" element={<RoleGuard allow={["kid"]}><KidDashboard /></RoleGuard>} />
        <Route path="/kid-login" element={<KidLogin />} />
        <Route path="/kid-detail/:id" element={<RoleGuard allow={["parent"]}><KidDetail /></RoleGuard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <FamilyProvider>
          <LibrariesProvider>
            <AppRoutes />
            <SaveErrorToast />
          </LibrariesProvider>
        </FamilyProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
