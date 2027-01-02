// What `claude-skin preview Header` draws: an idle session with a title and a branch.
import type { TurnState } from "@host";
import { createStore, fake } from "../../host/testing.tsx";
import { Header } from "./Header.tsx";

export default () => {
  fake.title = "Preview the header";
  fake.branch = "main";
  const { store } = createStore<TurnState>({ isLoading: false });
  return <Header turn={store} stock={() => null} />;
};
