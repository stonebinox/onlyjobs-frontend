import {
  Accordion,
  AccordionButton,
  AccordionIcon,
  AccordionItem,
  AccordionPanel,
  Alert,
  AlertDescription,
  AlertIcon,
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  IconButton,
  Input,
  Skeleton,
  Spinner,
  Text,
  Textarea,
  Tooltip,
  VStack,
} from "@chakra-ui/react";
import { MdAutoAwesome, MdRefresh } from "react-icons/md";
import { FaCopy } from "react-icons/fa";
import { useState, useEffect, useRef } from "react";

import { createApiClient } from "@/lib/apiClient";
import { scrollToItemStart } from "@/utils/scrollToItemStart";

interface GenerateAnswerProps {
  jobResultId?: string;
}

interface QnAItem {
  _id: string;
  question: string;
  answer: string;
  createdAt: string;
  updatedAt: string;
  unseenContent?: boolean;
}

export const GenerateAnswer = ({ jobResultId }: GenerateAnswerProps) => {
  const [question, setQuestion] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [regenerating, setRegenerating] = useState<boolean>(false);
  const [generatedAnswer, setGeneratedAnswer] = useState<string | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<string | null>(null);
  const [qnaHistory, setQnaHistory] = useState<QnAItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [customInstructions, setCustomInstructions] = useState<string>("");
  const [showCustomInstructions, setShowCustomInstructions] =
    useState<boolean>(false);
  // Set when a question points at content the generator can't open. `blocked`
  // drives the notice; the notes box stays so a later regenerate reuses them.
  const [unseen, setUnseen] = useState<{
    question: string;
    reference: string;
    blocked: boolean;
  } | null>(null);
  const [unseenContentNotes, setUnseenContentNotes] = useState<string>("");
  const unseenNotesRef = useRef<HTMLTextAreaElement>(null);
  const { createAnswer, getMatchQnAHistory } = createApiClient();
  const answerRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef<boolean>(false);

  // After a new/regenerated answer has rendered (and the loading skeleton is
  // gone), bring the START of the answer into view inside the drawer body.
  useEffect(() => {
    if (!pendingScrollRef.current || loading || regenerating || !generatedAnswer) return;
    pendingScrollRef.current = false;
    const frame = requestAnimationFrame(() => scrollToItemStart(answerRef.current));
    return () => cancelAnimationFrame(frame);
  }, [generatedAnswer, loading, regenerating]);

  // Reset state when jobResultId changes to avoid cross-job leakage
  useEffect(() => {
    setGeneratedAnswer(null);
    setCurrentQuestion(null);
    setQuestion("");
    setCustomInstructions("");
    setUnseen(null);
    setUnseenContentNotes("");
  }, [jobResultId]);

  useEffect(() => {
    if (unseen?.blocked && !loading && !regenerating) {
      unseenNotesRef.current?.focus();
    }
  }, [unseen, loading, regenerating]);

  // Fetch Q&A history when component loads or jobResultId changes
  useEffect(() => {
    if (jobResultId) {
      const fetchHistory = async () => {
        setLoadingHistory(true);
        try {
          const response = await getMatchQnAHistory(jobResultId);
          if (response?.success && response?.qnaHistory) {
            setQnaHistory(response.qnaHistory);
          }
        } catch (error) {
          console.error("Error fetching Q&A history:", error);
        } finally {
          setLoadingHistory(false);
        }
      };
      fetchHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobResultId]);

  const refreshHistory = async () => {
    if (!jobResultId) return;
    try {
      const historyResponse = await getMatchQnAHistory(jobResultId);
      if (historyResponse?.success && historyResponse?.qnaHistory) {
        setQnaHistory(historyResponse.qnaHistory);
      }
    } catch (error) {
      console.error("Error refreshing Q&A history:", error);
    }
  };

  // Notes only apply to the question they were written for
  const notesFor = (questionText: string) =>
    unseen?.question === questionText
      ? unseenContentNotes.trim() || undefined
      : undefined;

  const showUnseen = (questionText: string, reference: string) => {
    if (unseen?.question !== questionText) setUnseenContentNotes("");
    setUnseen({ question: questionText, reference, blocked: true });
  };

  const settleUnseen = (questionText: string) => {
    if (unseen?.question === questionText) {
      setUnseen({ ...unseen, blocked: false });
    } else {
      setUnseen(null);
      setUnseenContentNotes("");
    }
  };

  const handleGenerateAnswer = async () => {
    if (question.trim() === "") return;

    const questionText = question.trim();
    const instructions = customInstructions.trim() || undefined;
    try {
      setLoading(true);
      const response = await createAnswer(
        questionText,
        jobResultId,
        instructions,
        undefined,
        notesFor(questionText)
      );

      if (response?.code === "UNSEEN_CONTENT") {
        showUnseen(questionText, response.reference);
      } else if (response?.success && response?.answer) {
        settleUnseen(questionText);
        pendingScrollRef.current = true;
        setGeneratedAnswer(response.answer);
        setCurrentQuestion(questionText);
        setQuestion("");
        await refreshHistory();
      } else {
        console.error("Failed to generate answer:", response);
        throw new Error("Failed to generate answer");
      }
    } catch (error) {
      console.error("Error generating answer:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = async () => {
    if (!currentQuestion) return;

    const instructions = customInstructions.trim() || undefined;
    try {
      setRegenerating(true);
      const response = await createAnswer(
        currentQuestion,
        jobResultId,
        instructions,
        true,
        notesFor(currentQuestion)
      );

      if (response?.code === "UNSEEN_CONTENT") {
        showUnseen(currentQuestion, response.reference);
      } else if (response?.success && response?.answer) {
        settleUnseen(currentQuestion);
        pendingScrollRef.current = true;
        setGeneratedAnswer(response.answer);
        await refreshHistory();
      } else {
        console.error("Failed to regenerate answer:", response);
      }
    } catch (error) {
      console.error("Error regenerating answer:", error);
    } finally {
      setRegenerating(false);
    }
  };

  // The answer on screen belongs to the question that was just refused
  const answerBlocked = !!unseen?.blocked && unseen.question === currentQuestion;

  return (
    <VStack gap={4} mb={6} alignItems="flex-start">
      <Heading size="sm" fontWeight="semibold">
        Generate Answer
      </Heading>
      <Text size="md" color="gray.700">
        {jobResultId ? (
          <>
            Paste a question here from any job application to generate an answer
            based on your profile. The AI will do its best to match your{" "}
            <i>style</i> of writing and maintain consistency with previous answers
            for this application.
          </>
        ) : (
          "Paste any job-application question and get an answer drafted from your profile, in your writing style."
        )}
      </Text>

      {/* Q&A History — only shown in job context */}
      {jobResultId && qnaHistory.length > 0 && (
        <Box width="100%">
          <Text fontWeight="semibold" fontSize="sm" color="gray.600" mb={3}>
            Previous Q&A ({qnaHistory.length})
          </Text>
          <Box
            data-testid="qa-history-box"
            maxH={{ base: "none", md: "400px" }}
            overflowY={{ base: "visible", md: "auto" }}
          >
            <Accordion allowMultiple defaultIndex={[]}>
              {qnaHistory.map((item) => (
                <AccordionItem
                  key={item._id}
                  borderWidth="1px"
                  borderRadius="md"
                  mb={2}
                  borderLeft="3px solid"
                  borderLeftColor="blue.300"
                >
                  <h2>
                    <AccordionButton py={2} px={3}>
                      <Box flex="1" textAlign="left">
                        <Text
                          fontSize="xs"
                          color="gray.700"
                          fontStyle="italic"
                          noOfLines={1}
                          overflowWrap="anywhere"
                        >
                          {item.question}
                        </Text>
                      </Box>
                      <AccordionIcon />
                    </AccordionButton>
                  </h2>
                  <AccordionPanel pb={3} px={3} bg="gray.50">
                    <VStack spacing={2} alignItems="flex-start">
                      <Box width="100%">
                        <Text
                          fontWeight="bold"
                          fontSize="xs"
                          color="gray.500"
                          mb={1}
                          textTransform="uppercase"
                          letterSpacing="wide"
                        >
                          Question:
                        </Text>
                        <Text
                          fontSize="xs"
                          color="gray.700"
                          fontStyle="italic"
                          overflowWrap="anywhere"
                        >
                          {item.question}
                        </Text>
                      </Box>
                      <Box width="100%">
                        <Text
                          fontWeight="bold"
                          fontSize="xs"
                          color="gray.500"
                          mb={1}
                          textTransform="uppercase"
                          letterSpacing="wide"
                        >
                          Answer:
                        </Text>
                        <Text
                          fontSize="xs"
                          color="gray.800"
                          whiteSpace="pre-wrap"
                          lineHeight="1.5"
                          overflowWrap="anywhere"
                        >
                          {item.answer}
                        </Text>
                      </Box>
                      {item.unseenContent && (
                        <Alert
                          status="warning"
                          borderRadius="md"
                          py={2}
                          px={3}
                          alignItems="flex-start"
                          data-testid="qa-history-unseen-caution"
                        >
                          <AlertIcon boxSize={4} mr={2} />
                          <AlertDescription fontSize="xs">
                            This question points to content the assistant
                            couldn&apos;t open. Check this answer against it
                            before you submit.
                          </AlertDescription>
                        </Alert>
                      )}
                    </VStack>
                  </AccordionPanel>
                </AccordionItem>
              ))}
            </Accordion>
          </Box>
        </Box>
      )}

      {/* Composer: sticky at the bottom of the drawer scroll below lg so the
          Generate button is never below the fold on a phone. */}
      <Box
        data-testid="generate-composer"
        alignSelf="stretch"
        width={{ base: "auto", lg: "100%" }}
        position={{ base: "sticky", lg: "static" }}
        bottom={0}
        zIndex={1}
        bg="white"
        borderTop={{ base: "1px solid", lg: "none" }}
        borderColor="gray.200"
        mx={{ base: -6, lg: 0 }}
        px={{ base: 6, lg: 0 }}
        pt={{ base: 3, lg: 0 }}
        pb={{ base: 4, lg: 0 }}
      >
        <Flex
          direction={{ base: "column", lg: "row" }}
          gap={{ base: 3, lg: 4 }}
          width="100%"
          align={{ base: "stretch", lg: "center" }}
        >
          <Input
            type="text"
            placeholder="Paste your question here"
            onChange={(e) => setQuestion(e.target.value)}
            isDisabled={loading}
            value={question}
            flex={{ lg: 1 }}
            minW={0}
          />
          <Button
            variant="outline"
            colorScheme="blue"
            onClick={handleGenerateAnswer}
            leftIcon={<MdAutoAwesome />}
            isLoading={loading}
            loadingText="Generating..."
            size="md"
            isDisabled={loading}
            flexShrink={0}
            width={{ base: "100%", lg: "auto" }}
          >
            Generate
          </Button>
        </Flex>
      </Box>

      {unseen && (
        <VStack width="100%" alignItems="flex-start" gap={2}>
          {unseen.blocked && (
            <Alert
              status="warning"
              borderRadius="md"
              alignItems="flex-start"
              data-testid="unseen-content-notice"
            >
              <AlertIcon />
              <AlertDescription fontSize="sm" overflowWrap="anywhere" minW={0}>
                This question asks you to look at {unseen.reference}, and I
                can&apos;t open links, files or videos. Open it yourself, then
                write your take below and I&apos;ll help turn it into an answer.
                {answerBlocked &&
                  " The answer shown was drafted without the link being read and shouldn't be submitted as-is."}
              </AlertDescription>
            </Alert>
          )}
          <FormControl>
            <FormLabel fontSize="sm" overflowWrap="anywhere">
              Your take on {unseen.reference}
            </FormLabel>
            <Textarea
              ref={unseenNotesRef}
              value={unseenContentNotes}
              onChange={(e) => setUnseenContentNotes(e.target.value)}
              maxLength={1000}
              size="sm"
              rows={4}
              isDisabled={loading || regenerating}
            />
          </FormControl>
        </VStack>
      )}

      <VStack width="100%" alignItems="flex-start" gap={2}>
        <Button
          variant="link"
          size="xs"
          color="gray.500"
          onClick={() => setShowCustomInstructions((v) => !v)}
        >
          {showCustomInstructions
            ? "- Hide custom instructions"
            : "+ Add custom instructions"}
        </Button>
        {showCustomInstructions && (
          <Textarea
            placeholder='e.g. "keep it under 100 words", "emphasise startup experience", "make it casual"'
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            size="sm"
            rows={3}
            isDisabled={loading || regenerating}
          />
        )}
      </VStack>

      <Skeleton isLoaded={!loading} width="100%">
        {generatedAnswer && (
          <VStack
            width="100%"
            bg="gray.50"
            p={4}
            borderRadius="md"
            alignItems="flex-start"
            spacing={3}
            position="relative"
            ref={answerRef}
            scrollMarginTop={3}
          >
            {currentQuestion && (
              <Box width="100%">
                <Text
                  fontWeight="bold"
                  fontSize="xs"
                  color="gray.500"
                  mb={1}
                  textTransform="uppercase"
                  letterSpacing="wide"
                >
                  Question:
                </Text>
                <Text
                  fontSize="sm"
                  color="gray.700"
                  fontStyle="italic"
                  overflowWrap="anywhere"
                >
                  {currentQuestion}
                </Text>
              </Box>
            )}
            <Box
              width="100%"
              opacity={regenerating ? 0.4 : 1}
              transition="opacity 0.2s"
            >
              <Text
                fontWeight="bold"
                fontSize="xs"
                color="gray.500"
                mb={2}
                textTransform="uppercase"
                letterSpacing="wide"
              >
                Generated Answer:
              </Text>
              <Text
                whiteSpace="pre-wrap"
                fontSize="sm"
                color="gray.800"
                lineHeight="1.6"
                overflowWrap="anywhere"
              >
                {generatedAnswer}
              </Text>
            </Box>
            {regenerating && (
              <Box
                position="absolute"
                top="50%"
                left="50%"
                transform="translate(-50%, -50%)"
              >
                <Spinner size="md" color="blue.500" />
              </Box>
            )}
            <HStack width="100%" justifyContent="flex-end">
              <Tooltip label="Get a new variation" placement="auto" hasArrow>
                <IconButton
                  aria-label="regenerate"
                  icon={<MdRefresh />}
                  size="sm"
                  variant="outline"
                  onClick={handleRegenerate}
                  isLoading={regenerating}
                  isDisabled={regenerating || loading}
                />
              </Tooltip>
              <Tooltip label="Copy answer to clipboard" placement="auto" hasArrow>
                <IconButton
                  aria-label="copy"
                  icon={<FaCopy />}
                  size="sm"
                  variant="outline"
                  isDisabled={regenerating || answerBlocked}
                  onClick={() => {
                    navigator.clipboard.writeText(generatedAnswer || "");
                  }}
                />
              </Tooltip>
            </HStack>
          </VStack>
        )}
      </Skeleton>
    </VStack>
  );
};
