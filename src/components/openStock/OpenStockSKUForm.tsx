import Image from "next/image";
import { useState, useEffect } from "react";
import { Stamp, OffSaleMessage, OpenStock } from "@prisma/client";
import { Card } from "../ui/card";
import { Switch } from "../ui/switch";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import { Plus } from "lucide-react";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "../ui/select";
import { useForm, SubmitHandler, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { OpenStockSKUFormSchema, OpenStockSKUFormData } from "./OpenStockTypes";
import { toTitleCase } from "@/lib/textUtils";
import { DatePicker } from "@/components/ui/datepicker";
import { UNIT_OF_MEASURE_TITLES, countries } from "@/lib/openStock/constants";
import TextInputCard from "./TextInputCard";
import { string } from "zod";

type OpenStockFormParams = {
  workRequestId?: number | undefined;
  skuId?: number | undefined;
};
export default function OpenStockSKUForm({
  workRequestId,
  skuId,
}: OpenStockFormParams) {
  // Map country codes to Culture enum values
  const countryCultureMap = {
    US: "enUS",
    CA: "enCA",
    MX: "esMX",
  } as const;

  const {
    register,
    handleSubmit,
    formState: { errors },
    control,
    setValue,
    watch,
  } = useForm<OpenStockSKUFormData>({
    resolver: zodResolver(OpenStockSKUFormSchema),
    defaultValues: {
      cultures: [],
      skuNumber: "",
      productName: "",
      stamp: undefined,
      offSaleMessage: undefined,
      shortDescriptionenUS: "",
      longDescription: "",
    },
  });

  useEffect(() => {
    console.log("Getting SKU information...");
    async function getInfo() {
      const sku = await fetch(`/api/requests/openStock/${skuId}`, {
        method: "GET",
      });
      const data = await sku.json();
      let skuCultures = data.content.map((a: { culture: any }) => a.culture);
      setValue("cultures", skuCultures);
      setValue("skuNumber", data.sku);
      setValue("productName", data.content[0].productName);
      setValue("stamp", data.stamp as Stamp);
      setValue("offSaleMessage", data.offSaleMessage as OffSaleMessage);
    }
    getInfo();
  }, [skuId]);

  const cultures = watch("cultures") || [];
  const [recommendedProducts, setRecommendedProducts] = useState<string[]>([]);
  const [accessories, setAccessories] = useState<string[]>([]);
  const [shortDescriptionSeparate, setShortDescriptionSeparate] =
    useState<boolean>(false);

  const onSubmit: SubmitHandler<OpenStockSKUFormData> = (data) => {
    // Handle form submission
    fetch("/api/requests/openStock", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        data,
        workRequestNumber: workRequestId,
        recommendedProducts,
        accessories,
      }),
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card className="px-4 py-4">
        {/* SKU Country section*/}
        <Card className="gap-0 px-4">
          <h3 className="text-lg font-bold">Cultures</h3>
          <p>Toggle the markets where this SKU should be available.</p>
          <div className="grid grid-cols-3 mt-4 gap-4">
            {countries.map((country) => {
              const cultureValue =
                countryCultureMap[
                  country.code as keyof typeof countryCultureMap
                ];
              const checked = cultures.includes(cultureValue);
              return (
                <Card
                  key={country.code}
                  className="flex xl:flex-row px-4 gap-2 justify-between items-center w-full"
                >
                  <Image
                    src={country.imgSrc}
                    alt={country.name}
                    width={50}
                    height={50}
                  ></Image>
                  <div className="grow">
                    <p>{country.name}</p>
                    <p>{country.code}</p>
                  </div>
                  <Switch
                    checked={checked}
                    onCheckedChange={(isChecked) => {
                      const updated = isChecked
                        ? [...cultures, cultureValue]
                        : cultures.filter((c) => c !== cultureValue);
                      setValue("cultures", updated, { shouldValidate: true });
                    }}
                  />
                </Card>
              );
            })}
          </div>
          {errors.cultures && (
            <span className="text-red-500 text-xs">
              {errors.cultures.message}
            </span>
          )}
        </Card>

        {/* Two column layout div*/}
        <div className="grid grid-cols-2 gap-4">
          {/* SKU Number */}
          <TextInputCard
            id="skuNumber"
            title="SKU Number"
            subtitle="Enter the numeric base SKU (digits only)."
            placeholder="e.g., 60113"
            register={register}
            error={errors.skuNumber}
          />
          {/* Product Name */}
          <TextInputCard
            id="productName"
            title="Product Name"
            subtitle="Shown as the PDP title for en-US; translations can override per culture."
            placeholder="e.g., Product Name"
            register={register}
            error={errors.productName}
          />
          {/* Stamp */}
          <Card className="gap-0 px-4 py-4 h-full flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold">Stamp</h3>
              <p className="text-sm">
                Optional badge shown near the title (e.g., New, Limited Time).
              </p>
            </div>
            <Select
              value={watch("stamp") || ""}
              onValueChange={(value) =>
                setValue("stamp", value as Stamp, { shouldValidate: true })
              }
            >
              <SelectTrigger className="w-full mt-4">
                <SelectValue placeholder="Select a stamp" />
              </SelectTrigger>
              <SelectContent>
                {Object.values(Stamp).map((stamp) => (
                  <SelectItem key={stamp} value={stamp}>
                    {toTitleCase(stamp)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.stamp && (
              <span className="text-red-500 text-xs">
                {errors.stamp.message}
              </span>
            )}
          </Card>
          {/* Off-sale messaging */}
          <Card className="gap-0 px-4 py-4 h-full flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold">Off-Sale Messaging</h3>
              <p className="text-sm">
                Message if product is not available (e.g., Sold Out, Temporarily
                Unavailable).
              </p>
            </div>
            <Select
              value={watch("offSaleMessage") || ""}
              onValueChange={(value) =>
                setValue("offSaleMessage", value as OffSaleMessage, {
                  shouldValidate: true,
                })
              }
            >
              <SelectTrigger className="w-full mt-4">
                <SelectValue placeholder="Select a message" />
              </SelectTrigger>
              <SelectContent>
                {Object.values(OffSaleMessage).map((msg) => (
                  <SelectItem key={msg} value={msg}>
                    {toTitleCase(msg)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.offSaleMessage && (
              <span className="text-red-500 text-xs">
                {errors.offSaleMessage.message}
              </span>
            )}
          </Card>
        </div>

        {/* Short Description */}
        <Card className="gap-0 p-4">
          <div>
            <h3 className="text-lg font-bold">Short Description</h3>
            <p className="text-sm mb-4">
              Paragraph that shows above the long description.
            </p>
          </div>
          {cultures.includes("enUS") && cultures.includes("enCA") && (
            <div className="flex gap-4 items-center mb-4">
              <Switch
                onClick={() => {
                  setShortDescriptionSeparate(!shortDescriptionSeparate);
                  console.log(shortDescriptionSeparate);
                }}
                checked={shortDescriptionSeparate}
              />
              <p>Separate US/CA short descriptions</p>
            </div>
          )}

          {cultures.includes("enUS") &&
            cultures.includes("enCA") &&
            shortDescriptionSeparate && <p>enUS:</p>}
          <Textarea
            className="min-h-24"
            placeholder="Restore, replenish, and rejuvenate your skin's moisture."
            {...register("shortDescriptionenUS", {
              required: "Short Description is required",
            })}
          />

          {cultures.includes("enUS") &&
            cultures.includes("enCA") &&
            shortDescriptionSeparate && (
              <>
                <p>enCA:</p>
                <Textarea
                  className="min-h-24"
                  placeholder="Restore, replenish, and rejuvenate your skin's moisture."
                  {...register("shortDescriptionenCA", {
                    required: "Short Description is required",
                  })}
                />
              </>
            )}
          {errors.shortDescriptionenUS && (
            <span className="text-red-500 text-xs">
              {errors.shortDescriptionenUS.message}
            </span>
          )}
        </Card>

        {/*Long Description*/}
        <Card className="gap-0 p-4">
          <div>
            <h3 className="text-lg font-bold">Long Description</h3>
            <p className="text-sm">
              Rich text body (bold, italic, lists, links allowed).
            </p>
          </div>
          <Textarea
            className="mt-4 min-h-24"
            placeholder="Restore, replenish, and rejuvenate your skin's moisture."
            {...register("longDescription", {
              required: "Long Description is required",
            })}
          />
          {errors.longDescription && (
            <span className="text-red-500 text-xs">
              {errors.longDescription.message}
            </span>
          )}
          <Card className="gap-0 p-4 mt-4">
            <div>
              <h3 className="text-lg font-bold">Product Detail Page (PDP)</h3>
              <p className="text-sm">
                Flag if a new PDP is needed for this SKU and include the Work
                Request #
              </p>
            </div>
            <Input
              placeholder="PDP Work Request #"
              className="mt-4"
              {...register("pdpWorkRequest", {
                required: "Product Name is required",
              })}
            />
          </Card>
        </Card>
        {/* Unit of Measure fields */}
        <Card className="gap-0 p-4 mt-4">
          <div>
            <h3 className="text-lg font-bold">Unit of Measure</h3>
            <p className="text-sm mb-4">
              Product size information (e.g., 2 products, 8 fl oz, 237 ml).
            </p>
          </div>
          <div className="flex flex-col gap-4">
            {cultures.map((culture) => {
              const unitOfMeasureValueField =
                `unitOfMeasureValue${culture}` as keyof OpenStockSKUFormData;
              const unitOfMeasureTitleField =
                `unitOfMeasureTitle${culture}` as keyof OpenStockSKUFormData;

              return (
                <Card
                  className="gap-0 p-4 w-full flex-row items-center justify-between"
                  key={culture}
                >
                  <div className="flex items-center justify-start">
                    <Image
                      src={
                        countries.find((c) => c.cultureCode === culture)
                          ?.imgSrc ?? ""
                      }
                      alt={culture}
                      width={40}
                      height={40}
                    />
                    <p className="pl-4">
                      {countries.find((c) => c.cultureCode === culture)?.name}
                    </p>
                  </div>

                  <div className="flex flex-row items-center">
                    <Input
                      className="w-32 mr-4"
                      placeholder="Value"
                      {...register(unitOfMeasureValueField)}
                    />
                    <Controller
                      control={control}
                      name={unitOfMeasureTitleField}
                      defaultValue={""}
                      render={({ field }) => (
                        <Select
                          value={(field.value ?? "") as string}
                          onValueChange={(v) => {
                            field.onChange(v);
                          }}
                        >
                          <SelectTrigger className="w-36">
                            <SelectValue placeholder="Select a title" />
                          </SelectTrigger>
                          <SelectContent>
                            {UNIT_OF_MEASURE_TITLES.map((msg) => (
                              <SelectItem key={msg} value={msg}>
                                {msg}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                </Card>
              );
            })}
          </div>
        </Card>
        {/* Flex wrapper for side-by-side elements */}
        <div className="w-full flex flex-row gap-4">
          <Card className="gap-0 p-4 w-full">
            <div>
              <h3 className="text-lg font-bold">Savings Amount</h3>
              <p className="text-sm">
                Enter a currency amount (e.g., 5.00), not a percentage.
              </p>
            </div>
            {cultures.map((culture) => {
              const savingsAmountField =
                `savingsAmount${culture}` as keyof OpenStockSKUFormData;
              return (
                <Card key={culture} className="gap-0 px-4 py-2 mt-4">
                  <div className="flex items-center mt-2">
                    <Image
                      src={
                        countries.find((c) => c.cultureCode === culture)
                          ?.imgSrc ?? ""
                      }
                      alt={culture}
                      className="inline mr-2"
                      height={40}
                      width={40}
                    />
                    <Input
                      placeholder={`Savings Amount for ${culture} (${
                        countries.find((c) => c.cultureCode === culture)
                          ?.currency
                      })`}
                      {...register(savingsAmountField)}
                    />
                  </div>
                </Card>
              );
            })}
          </Card>
          {/* Off-sale messaging dates */}
          <Card className="gap-0 p-4 w-full">
            <div>
              <h3 className="text-lg font-bold">Sale Dates</h3>
              <p className="text-sm">Set the on/off sale window per market.</p>
            </div>
            {cultures.map((culture) => {
              const onSaleField =
                `onSaleDate${culture}` as keyof OpenStockSKUFormData;
              const offSaleField =
                `offSaleDate${culture}` as keyof OpenStockSKUFormData;
              return (
                <Card key={culture} className="gap-0 px-4 py-2 mt-4">
                  <div className="flex items-center mt-2">
                    <Image
                      src={
                        countries.find((c) => c.cultureCode === culture)
                          ?.imgSrc ?? ""
                      }
                      alt={culture}
                      className="inline mr-2"
                      height={40}
                      width={40}
                    />
                    <div className="flex flex-col w-full">
                      <label>On Sale Date:</label>
                      <Controller
                        control={control}
                        name={onSaleField}
                        render={({ field }) => {
                          const dateValue = field.value
                            ? new Date(field.value as string)
                            : undefined;
                          return (
                            <div className="mb-2">
                              <DatePicker
                                date={dateValue}
                                setDate={(d) =>
                                  field.onChange(d ? d.toLocaleString() : "")
                                }
                              />
                            </div>
                          );
                        }}
                      />
                      <label>Off Sale Date:</label>
                      <Controller
                        control={control}
                        name={offSaleField}
                        render={({ field }) => {
                          const dateValue = field.value
                            ? new Date(field.value as string)
                            : undefined;
                          return (
                            <DatePicker
                              date={dateValue}
                              setDate={(d) =>
                                field.onChange(d ? d.toLocaleString() : "")
                              }
                            />
                          );
                        }}
                      />
                    </div>
                  </div>
                </Card>
              );
            })}
          </Card>
        </div>
        <Card className="gap-0 p-4">
          <div>
            <h3 className="text-lg font-bold">Recommended Products</h3>
            <p className="text-sm">
              Add SKUs to recommend with this product. Type a SKU and press
              Enter, or paste a comma/space separated list to add multiple at
              once.
            </p>
          </div>

          <Card className="gap-0 py-4 px-4 mt-2">
            <Controller
              control={control}
              name={"recommendedProducts" as keyof OpenStockSKUFormData}
              render={({ field }) => (
                <Input
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                    }
                  }}
                  onKeyUp={(e) => {
                    e.preventDefault();
                    if (e.key === "Enter") {
                      setRecommendedProducts((prev) => [
                        ...new Set([
                          ...prev,
                          ...(typeof field.value === "string"
                            ? field.value
                            : ""
                          ).split(","),
                        ]),
                      ]);
                      // Clear the controlled field after adding
                      field.onChange("");
                    }
                  }}
                  onChange={(e) => {
                    field.onChange(e.target.value);
                  }}
                  value={field.value ?? ""}
                  placeholder="e.g. 119, 6601..."
                ></Input>
              )}
            ></Controller>
          </Card>

          <div className="flex flex-row gap-2 mt-2">
            {recommendedProducts.map((val) => (
              <div
                key={val}
                className="bg-gray-200  dark:bg-gray-700   rounded-full px-4 py-1 flex transition hover:bg-gray-300 hover:dark:bg-gray-500"
              >
                <p key={val}>{val}</p>
                <button
                  className="pl-2"
                  onClick={() => {
                    setRecommendedProducts((prev) => {
                      const newRecommended = [...prev];
                      const index = newRecommended.indexOf(val);
                      newRecommended.splice(index, 1);
                      return newRecommended;
                    });
                  }}
                >
                  x
                </button>
              </div>
            ))}
          </div>

          {errors.recommendedProducts && (
            <span className="text-red-500 text-xs">
              {errors.recommendedProducts.message}
            </span>
          )}
        </Card>
        {/* Accessories */}
        <Card className="gap-0 p-4">
          <div>
            <h3 className="text-lg font-bold">Accessories</h3>
            <p className="text-sm">
              Include product accessories shown alongside this SKU. Type a SKU
              or paste a list.
            </p>
          </div>

          <Card className="gap-0 py-4 px-4 mt-2">
            <Controller
              control={control}
              name={"accessories" as keyof OpenStockSKUFormData}
              render={({ field }) => (
                <Input
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                    }
                  }}
                  onKeyUp={(e) => {
                    e.preventDefault();
                    if (e.key === "Enter") {
                      setAccessories((prev) => [
                        ...new Set([
                          ...prev,
                          ...(typeof field.value === "string"
                            ? field.value
                            : ""
                          ).split(","),
                        ]),
                      ]);
                      // Clear the controlled field after adding
                      field.onChange("");
                    }
                  }}
                  onChange={(e) => {
                    field.onChange(e.target.value);
                  }}
                  value={field.value ?? ""}
                  placeholder="e.g. 119, 6601..."
                ></Input>
              )}
            ></Controller>
          </Card>

          <div className="flex flex-row gap-2 mt-2">
            {accessories.map((val) => (
              <div
                key={val}
                className="bg-gray-200  dark:bg-gray-700   rounded-full px-4 py-1 flex transition hover:bg-gray-300 hover:dark:bg-gray-500"
              >
                <p key={val}>{val}</p>
                <button
                  className="pl-2"
                  onClick={() => {
                    setAccessories((prev) => {
                      const newRecommended = [...prev];
                      const index = newRecommended.indexOf(val);
                      newRecommended.splice(index, 1);
                      return newRecommended;
                    });
                  }}
                >
                  x
                </button>
              </div>
            ))}
          </div>

          {errors.accessories && (
            <span className="text-red-500 text-xs">
              {errors.accessories.message}
            </span>
          )}
        </Card>
        <div className="sticky bottom-2 w-full py-6 bg-gray-600 rounded-2xl px-4 flex justify-end gap-4">
          <Button type="button">
            <Plus />
            Add another SKU
          </Button>
          <Button type="submit">Save</Button>
        </div>
      </Card>
    </form>
  );
}
