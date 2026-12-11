import {
  Alert,
  AlertIcon,
  AlertTitle,
  AlertDescription,
  Box,
  Button,
  HStack,
  Text,
} from "@chakra-ui/react";
import { FiMessageSquare } from "react-icons/fi";

interface NoQnABannerProps {
  answeredQuestionsCount?: number;
  onStartQnA: () => void;
  onDismiss: () => void;
}

export const NoQnABanner = ({
  answeredQuestionsCount = 0,
  onStartQnA,
  onDismiss,
}: NoQnABannerProps) => {
  if (answeredQuestionsCount > 0) {
    return null;
  }

  return (
    <Alert
      status="info"
      borderRadius="md"
      mb={4}
      flexDirection={{ base: "column", md: "row" }}
      alignItems={{ base: "flex-start", md: "center" }}
    >
      <AlertIcon />
      <Box flex="1">
        <AlertTitle>Improve Your Job Matching Odds</AlertTitle>
        <AlertDescription>
          <Text>
            Answer a handful of questions to improve your chances of getting better job matches.{" "}
            <Text as="span" fontWeight="medium">
              Q&amp;A helps us understand your preferences and find more relevant opportunities for you.
            </Text>
          </Text>
        </AlertDescription>
      </Box>
      <HStack mt={{ base: 3, md: 0 }} ml={{ base: 0, md: 4 }}>
        <Button
          leftIcon={<FiMessageSquare />}
          colorScheme="blue"
          size="sm"
          onClick={onStartQnA}
        >
          Start Q&amp;A
        </Button>
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      </HStack>
    </Alert>
  );
};

