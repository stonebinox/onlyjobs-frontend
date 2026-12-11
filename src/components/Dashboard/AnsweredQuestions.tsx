import React, { Fragment } from "react";
import {
  Alert,
  AlertIcon,
  Accordion,
  AccordionItem,
  AccordionButton,
  AccordionPanel,
  AccordionIcon,
  Box,
  Text,
  Badge,
  VStack,
  Heading,
  HStack,
  Button,
} from "@chakra-ui/react";
import { FiEdit, FiMic } from "react-icons/fi";
import { AnsweredQuestion } from "@/types/AnsweredQuestion";

interface AnsweredQuestionsProps {
  answeredQuestions: AnsweredQuestion[];
  changeCurrentQuestion: (
    questionId: string,
    question: string,
    answer: string,
    isEdit?: boolean
  ) => void;
  error?: string | null;
  onRetry?: () => void;
}

export const AnsweredQuestions = ({
  answeredQuestions,
  changeCurrentQuestion,
  error,
  onRetry,
}: AnsweredQuestionsProps) => {
  if (error) {
    return (
      <Alert status="error" borderRadius="xl" mt={4}>
        <AlertIcon />
        <Text fontSize="sm" flex="1">
          {error}
        </Text>
        {onRetry && (
          <Button size="sm" onClick={onRetry}>
            Retry
          </Button>
        )}
      </Alert>
    );
  }

  const answered = answeredQuestions.filter((item) => !item.skipped);
  const skipped = answeredQuestions.filter((item) => item.skipped);

  if (answered.length === 0 && skipped.length === 0) {
    return (
      <Box py={4} textAlign="center" mt={4}>
        <Heading size="md" mb={2}>
          Your Previous Answers
        </Heading>
        <Text color="gray.500">No answered questions yet.</Text>
      </Box>
    );
  }

  const formatDescription = (description: string) => {
    if (description.trim() === "") {
      return "No answer provided.";
    }

    const lines = description.split("\n");

    return lines.map((line, index) => (
      <Fragment key={index}>
        <span>{line}</span>
        <br />
      </Fragment>
    ));
  };

  return (
    <VStack spacing={4} align="stretch" mt={4}>
      <Heading size="md">Your Previous Answers</Heading>
      {answered.length > 0 && (
        <Text size="md" color="gray.700">
          Here are the questions you have answered so far. Click on any
          question to edit your answer.
        </Text>
      )}
      <Accordion allowMultiple defaultIndex={[]}>
        {answered.map((item) => (
          <AccordionItem
            key={item.id}
            borderWidth="1px"
            borderRadius="md"
            mb={2}
          >
            <h2>
              <AccordionButton py={3}>
                <Box flex="1" textAlign="left" fontWeight="medium">
                  {item.question}
                </Box>
                <HStack spacing={2} mr={2}>
                  {item.stale && (
                    <Badge colorScheme="orange" variant="subtle">
                      Older question
                    </Badge>
                  )}
                  <Badge
                    colorScheme={item.mode === "text" ? "blue" : "blue"}
                    variant="subtle"
                  >
                    {item.mode === "text" ? (
                      <HStack spacing={1}>
                        <FiEdit size="12px" />
                        <Text fontSize="xs">Text</Text>
                      </HStack>
                    ) : (
                      <HStack spacing={1}>
                        <FiMic size="12px" />
                        <Text fontSize="xs">Voice</Text>
                      </HStack>
                    )}
                  </Badge>
                </HStack>
                <AccordionIcon />
              </AccordionButton>
            </h2>
            <AccordionPanel pb={4} bg="gray.50">
              <VStack align="start" spacing={2}>
                <Text fontWeight="bold" fontSize="sm" color="gray.600">
                  Your Answer:
                </Text>
                <Text>{formatDescription(item.answer)}</Text>
                <Button
                  size={"sm"}
                  variant="outline"
                  colorScheme="blue"
                  mt={4}
                  leftIcon={<FiEdit />}
                  onClick={() =>
                    changeCurrentQuestion(item.id, item.question, item.answer)
                  }
                >
                  Edit Answer
                </Button>
              </VStack>
            </AccordionPanel>
          </AccordionItem>
        ))}
      </Accordion>
      {skipped.length > 0 && (
        <VStack spacing={2} align="stretch">
          <Heading size="sm">Skipped questions</Heading>
          {skipped.map((item) => (
            <HStack
              key={item.id}
              borderWidth="1px"
              borderRadius="md"
              p={3}
              justify="space-between"
              spacing={3}
            >
              <Box flex="1" fontWeight="medium">
                {item.question}
              </Box>
              {item.stale && (
                <Badge colorScheme="orange" variant="subtle">
                  Older question
                </Badge>
              )}
              <Badge colorScheme="gray" variant="subtle">
                Skipped
              </Badge>
              <Button
                size="sm"
                variant="outline"
                colorScheme="blue"
                onClick={() =>
                  changeCurrentQuestion(item.id, item.question, "", false)
                }
              >
                Answer now
              </Button>
            </HStack>
          ))}
        </VStack>
      )}
    </VStack>
  );
};
