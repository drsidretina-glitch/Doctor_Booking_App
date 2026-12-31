import { redirect } from "next/navigation";
import { getStaff } from "@/lib/staff";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  if (await getStaff()) redirect("/staff");
  return (
    <>
      <h1>Staff sign in</h1>
      <LoginForm />
    </>
  );
}
