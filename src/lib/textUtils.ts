export function toTitleCase(str: string) {
  let newStr = str;
  newStr = newStr.replaceAll("_", " ");
  newStr = newStr.replace(
    /\w\S*/g,
    (text) => text.charAt(0).toUpperCase() + text.substring(1).toLowerCase()
  );
  return newStr;
}

export function formatPrice(value: number) {
  if (isNaN(value)) return "0.00";
  return Number(value).toFixed(2);
}
