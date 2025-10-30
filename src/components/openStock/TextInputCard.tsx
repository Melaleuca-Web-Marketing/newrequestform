import { FieldError, UseFormRegister } from "react-hook-form";
import { Card } from "../ui/card";
import { OpenStock } from "@prisma/client";
import { Input } from "../ui/input";
import z from "zod";
import { OpenStockSKUFormSchema } from "./OpenStockTypes";

type OpenStockData = z.infer<typeof OpenStockSKUFormSchema>;

type TextInputCardProps = {
  id: keyof OpenStockData;
  title: string;
  subtitle: string;
  placeholder?: string;
  register: UseFormRegister<OpenStockData>;
  error?: FieldError;
  required?: boolean;
};
export default function TextInputCard({
  register,
  error,
  id,
  title,
  subtitle,
  placeholder,
  required,
}: TextInputCardProps) {
  return (
    <Card className="gap-0 px-4 py-4 h-full flex flex-col justify-between">
      <div>
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="text-sm">{subtitle}</p>
      </div>
      <Input
        placeholder={placeholder}
        className="mt-4"
        {...register(id, { required })}
      />
      {error && <span className="text-red-500 text-xs">{error.message}</span>}
    </Card>
  );
}
