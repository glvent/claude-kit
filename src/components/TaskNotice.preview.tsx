// What `claude-skin preview TaskNotice` draws.
import { Box, Text } from "@host";
import { TaskNotice } from "./TaskNotice.tsx";

const stock = () => <Text>stock</Text>;

export default () => (
  <Box flexDirection="column">
    <TaskNotice summary='Agent "Rebuild smart-select module" finished' color="success" duration="6m 42s" note={null} stock={stock} />
    <TaskNotice summary='Background command "npm run dev" failed' color="error" duration="12s" note={null} stock={stock} />
    <TaskNotice summary='Background agent "Fix tests" was stopped' color="warning" duration={null} note={null} stock={stock} />
  </Box>
);
