import { SignIn, SignUp } from "@clerk/clerk-react";

export function ClerkSignIn() {
  return (
    <div className="min-h-screen bg-app-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <SignIn
          appearance={{
            elements: {
              formButtonPrimary: "bg-accent-cyan text-app-bg hover:bg-cyan-400 font-bold",
              card: "bg-panel-bg border border-gray-800 shadow-2xl",
              headerTitle: "text-2xl font-bold text-body-text",
              headerSubtitle: "text-text-muted",
              socialButtonsBlockButton: "bg-card-bg border border-gray-800 hover:bg-gray-800",
            },
          }}
          routing="path"
          path="/login"
          signUpUrl="/signup"
          fallbackRedirectUrl="/dashboard"
        />
      </div>
    </div>
  );
}

export function ClerkSignUp() {
  return (
    <div className="min-h-screen bg-app-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <SignUp
          appearance={{
            elements: {
              formButtonPrimary: "bg-accent-cyan text-app-bg hover:bg-cyan-400 font-bold",
              card: "bg-panel-bg border border-gray-800 shadow-2xl",
              headerTitle: "text-2xl font-bold text-body-text",
              headerSubtitle: "text-text-muted",
              socialButtonsBlockButton: "bg-card-bg border border-gray-800 hover:bg-gray-800",
            },
          }}
          routing="path"
          path="/signup"
          signInUrl="/login"
          fallbackRedirectUrl="/dashboard"
        />
      </div>
    </div>
  );
}
