import { Redirect } from "expo-router";
import { useState } from "react";
import { CheckFlow } from "../components/CheckFlow";
import { take } from "../lib/checking";

export default function Result() {
  const [input] = useState(take);
  return input ? <CheckFlow input={input} /> : <Redirect href="/" />;
}
