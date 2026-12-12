import { SignupConfirm } from "./confirm";
import { SignupDone } from "./done";
import { SignupIndex } from "./form";
import { SignupSent } from "./sent";

export const views = {
  "signup/index": SignupIndex,
  "signup/confirm": SignupConfirm,
  "signup/done": SignupDone,
  "signup/sent": SignupSent,
};
