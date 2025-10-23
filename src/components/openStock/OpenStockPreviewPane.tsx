import Image from "next/image";

export default function OpenStockPreviewPane() {
  return (
    <div className="bg-white text-black rounded-2xl p-6 shadow-md border border-gray-200 font-productStore">
      <link
        href="https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,100..900;1,100..900&display=swap"
        rel="stylesheet"
      ></link>
      <section className="flex">
        <div>
          <Image
            src="/placeholder.png"
            alt="Placeholder"
            width={68}
            height={68}
            className="border-primaryCol border-2"
          ></Image>
        </div>
        <div>
          <Image
            src="/placeholder.png"
            alt="Placeholder"
            width={436}
            height={436}
          ></Image>
        </div>
        <div>
          <h3 className="text-4xl">Untitled Product</h3>
          <p>Item: | Size:</p>
          <p>
            <span className="text-4xl font-bold font-productStore">
              $00.00{" "}
            </span>
            Member
          </p>
          <p>$00.00 Non-Member</p>
          <p className="text-2xl font-bold">0 Points</p>
          <hr className="bg-gray-200 my-4" />
        </div>
      </section>
      <div className="bg-gray-200 w-full text-center py-4 mt-4">
        <h4 className="font-productStore font-medium">ABOUT THIS PRODUCT</h4>
      </div>
    </div>
  );
}
