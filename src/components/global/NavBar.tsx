import { Button } from "@/components/ui/button";
import { ModeToggle } from "../ui/themeswitch";

export default function NavBar() {
  return (
    <nav className="p-4 w-full flex justify-between">
      <h1 className="text-lg font-bold">
        <span className="text-green-800">Melaleuca</span> Request Form
      </h1>
      <div className="gap-2 flex flex-row">
        <Button>Dashboard</Button>
        <ModeToggle />
      </div>
    </nav>
  );
}
