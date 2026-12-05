// Confere que o Supabase local deste projeto está de pé antes do `supabase test db`.
// Não sobe sozinho, para não brigar com o Supabase local de outro projeto (D-064).
import { execSync } from "node:child_process";

try {
  execSync("npx supabase status", { stdio: "ignore" });
} catch {
  console.error(
    "\n✖ O Supabase local do Puesto Ya não está rodando.\n" +
      "  Confira `docker ps`, pare o Supabase de outro projeto e rode `npx supabase start`.\n",
  );
  process.exit(1);
}
