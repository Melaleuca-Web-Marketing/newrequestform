import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogClose,
} from "../ui/dialog";
import { Button } from "../ui/button";

type SubmitDialogProps = {
  id: string;
};

export default function SubmitDialog({ id }: SubmitDialogProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={"secondary"}>Submit to Web Content</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Are you sure?</DialogTitle>
          <DialogDescription>
            Submitting this work request to Web Content will lock it and you
            will no longer be able to make changes to the content within this
            request.
          </DialogDescription>
        </DialogHeader>
        <div className="grid  grid-cols-2 w-full justify-around gap-2">
          <DialogClose asChild>
            <Button className="w-full">Cancel</Button>
          </DialogClose>

          <Button
            variant={"secondary"}
            className="w-full"
            onClick={(e) => {
              e.preventDefault();
              fetch(`/api/workRequest/${id}/submit`, {
                method: "POST",
              });
            }}
          >
            Submit Request
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
