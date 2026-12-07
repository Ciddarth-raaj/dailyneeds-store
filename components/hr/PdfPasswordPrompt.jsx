import React, { useCallback, useRef, useState } from "react";
import {
  Alert,
  AlertIcon,
  Button,
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
} from "@chakra-ui/react";

/**
 * The password box for an e-Aadhaar PDF.
 *
 *   const pdfPassword = usePdfPassword();
 *   imageFromFile(file, { getPassword: pdfPassword.ask });
 *   ...
 *   {pdfPassword.prompt}
 *
 * `ask(isRetry)` opens the box and resolves with what was typed, or null on
 * Cancel. The password is used to open the file in the browser and is never
 * sent anywhere or kept.
 */
export function usePdfPassword() {
  const [state, setState] = useState(null); // { retry } while open
  const [value, setValue] = useState("");
  const pending = useRef(null);
  const input = useRef(null);

  const finish = (answer) => {
    const resolve = pending.current;
    pending.current = null;
    setState(null);
    setValue("");
    if (resolve) resolve(answer);
  };

  const ask = useCallback(
    (retry = false) =>
      new Promise((resolve) => {
        if (pending.current) pending.current(null);
        pending.current = resolve;
        setValue("");
        setState({ retry: !!retry });
      }),
    []
  );

  const prompt = (
    <Modal isOpen={!!state} onClose={() => finish(null)} initialFocusRef={input} isCentered size="sm">
      <ModalOverlay />
      <ModalContent mx={4}>
        <ModalHeader fontSize="md">PDF password</ModalHeader>
        <ModalBody>
          <form
            id="pdf-password-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (value) finish(value);
            }}
          >
            {state && state.retry ? (
              <Alert status="error" fontSize="sm" mb={3}>
                <AlertIcon />
                That password is not right. Try again.
              </Alert>
            ) : null}
            <FormControl>
              <FormLabel fontSize="sm">This PDF is password protected</FormLabel>
              <Input
                ref={input}
                size="sm"
                type="password"
                autoComplete="off"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <FormHelperText fontSize="xs">
                For an e-Aadhaar: the first 4 letters of the name in CAPITALS, then the year of birth - e.g. SURE1990.
              </FormHelperText>
            </FormControl>
          </form>
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="ghost" mr={3} onClick={() => finish(null)}>
            Cancel
          </Button>
          <Button size="sm" colorScheme="purple" type="submit" form="pdf-password-form" isDisabled={!value}>
            Open
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );

  return { ask, prompt };
}

export default usePdfPassword;
