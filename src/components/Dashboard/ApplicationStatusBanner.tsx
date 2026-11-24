import {
  Button,
  Divider,
  HStack,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  Textarea,
  VStack,
  useDisclosure,
  Wrap,
  WrapItem,
} from "@chakra-ui/react";
import { useEffect, useState } from "react";

import { createApiClient } from "@/lib/apiClient";
import { JobResult } from "@/types/JobResult";
import { RejectionSignalSummary } from "@/types/RejectionSignalSummary";
import { trackEvent } from "@/utils/analytics";

// Reason categories matching the backend
const REASON_CATEGORIES = {
  salary: "Salary too low",
  location: "Location/remote policy",
  skills_gap: "Missing required skills",
  company_type: "Company size/stage",
  role_mismatch: "Role doesn't match goals",
  job_inactive: "Job no longer available",
  other: "Other",
} as const;

type ReasonCategory = keyof typeof REASON_CATEGORIES;

const SUBMIT_ERROR = "Couldn't save your answer. Please try again.";

interface ApplicationStatusBannerProps {
  jobResult: JobResult | null;
  onStatusUpdate?: (
    matchId: string,
    applied: boolean,
    signal?: RejectionSignalSummary | null
  ) => void;
  onClose?: () => void;
}

export const ApplicationStatusBanner = ({
  jobResult,
  onStatusUpdate,
  onClose,
}: ApplicationStatusBannerProps) => {
  const [submittingButton, setSubmittingButton] = useState<"yes" | "no" | null>(
    null
  );
  const [hasAnswered, setHasAnswered] = useState(false);
  const [selectedReason, setSelectedReason] = useState<ReasonCategory | null>(
    null
  );
  const [reasonDetails, setReasonDetails] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { markMatchApplied } = createApiClient();
  const {
    isOpen: isReasonModalOpen,
    onOpen: openReasonModal,
    onClose: closeReasonModal,
  } = useDisclosure();

  useEffect(() => {
    setHasAnswered(false);
    setSelectedReason(null);
    setReasonDetails("");
    setSubmitError(null);
    closeReasonModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobResult?._id]);

  // Don't show banner if no job result, if already answered, or if user just answered
  if (!jobResult || jobResult.applied !== null || hasAnswered) {
    return null;
  }

  const handleYesClick = async () => {
    if (submittingButton !== null) return;
    setSubmittingButton("yes");
    setSubmitError(null);
    try {
      const response = await markMatchApplied(jobResult._id, true);
      if (response?.error) {
        setSubmitError(SUBMIT_ERROR);
      } else {
        trackEvent("match_applied");
        setHasAnswered(true);
        if (jobResult) {
          jobResult.applied = true;
        }
        onStatusUpdate?.(jobResult._id, true);
        if (onClose) {
          setTimeout(() => {
            onClose();
          }, 300);
        }
      }
    } catch (error) {
      console.error("Error updating applied status:", error);
      setSubmitError(SUBMIT_ERROR);
    } finally {
      setSubmittingButton(null);
    }
  };

  const handleNoClick = () => {
    // Open the reason picker modal
    openReasonModal();
  };

  const handleReasonSubmit = async () => {
    if (!selectedReason || submittingButton !== null) return;
    if (selectedReason === "other" && !reasonDetails.trim()) return;

    setSubmittingButton("no");
    setSubmitError(null);
    try {
      const response = await markMatchApplied(
        jobResult._id,
        false,
        selectedReason,
        reasonDetails.trim() || undefined
      );
      if (response?.error) {
        setSubmitError(SUBMIT_ERROR);
      } else {
        setHasAnswered(true);
        if (jobResult) {
          jobResult.applied = false;
        }
        closeReasonModal();
        onStatusUpdate?.(jobResult._id, false, response?.signal ?? null);
        if (onClose) {
          setTimeout(() => {
            onClose();
          }, 300);
        }
      }
    } catch (error) {
      console.error("Error updating applied status:", error);
      setSubmitError(SUBMIT_ERROR);
    } finally {
      setSubmittingButton(null);
    }
  };

  const handleModalClose = () => {
    setSelectedReason(null);
    setReasonDetails("");
    closeReasonModal();
  };

  const jobTitle = jobResult.job?.title || "this job";
  const companyName = jobResult.job?.company || "this company";

  return (
    <>
      <VStack align="stretch" spacing={4} width="100%">
        <Text fontWeight="medium" fontSize="sm" color="gray.700">
          Did you apply to {jobTitle} at {companyName}?
        </Text>
        <HStack spacing={3}>
          <Button
            colorScheme="green"
            size="sm"
            onClick={handleYesClick}
            isLoading={submittingButton === "yes"}
            loadingText="Saving..."
            isDisabled={submittingButton !== null}
          >
            Yes
          </Button>
          <Button
            colorScheme="red"
            variant="outline"
            size="sm"
            onClick={handleNoClick}
            isDisabled={submittingButton !== null}
          >
            No
          </Button>
        </HStack>
        {submitError && !isReasonModalOpen && (
          <Text role="alert" fontSize="sm" color="red.500">
            {submitError}
          </Text>
        )}
      </VStack>
      <Divider />

      {/* Reason Picker Modal */}
      <Modal
        allowPinchZoom
        isOpen={isReasonModalOpen}
        onClose={handleModalClose}
        size={{ base: "full", sm: "md" }}
        motionPreset="slideInBottom"
      >
        <ModalOverlay />
        <ModalContent mx={{ base: 0, sm: 4 }} my={{ base: 0, sm: "auto" }}>
          <ModalHeader fontSize={{ base: "lg", sm: "md" }}>
            Why didn&apos;t you apply?
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={4}>
            <Text fontSize="sm" color="gray.600" mb={4}>
              Help us improve your matches by telling us why this job
              wasn&apos;t right for you.
            </Text>
            <Wrap spacing={2}>
              {(Object.keys(REASON_CATEGORIES) as ReasonCategory[]).map(
                (category) => (
                  <WrapItem key={category}>
                    <Button
                      size={{ base: "md", sm: "sm" }}
                      variant={
                        selectedReason === category ? "solid" : "outline"
                      }
                      colorScheme={
                        selectedReason === category ? "blue" : "gray"
                      }
                      onClick={() => setSelectedReason(category)}
                    >
                      {REASON_CATEGORIES[category]}
                    </Button>
                  </WrapItem>
                )
              )}
            </Wrap>

            {/* Show details textarea for any selection (optional for all) */}
            {selectedReason && (
              <Textarea
                mt={4}
                placeholder={
                  selectedReason === "other"
                    ? "Please tell us more..."
                    : "Add details (optional)"
                }
                size="sm"
                value={reasonDetails}
                onChange={(e) => setReasonDetails(e.target.value)}
                rows={3}
              />
            )}
            {submitError && (
              <Text role="alert" fontSize="sm" color="red.500" mt={3}>
                {submitError}
              </Text>
            )}
          </ModalBody>

          <ModalFooter>
            <Button
              variant="ghost"
              mr={3}
              onClick={handleModalClose}
              size={{ base: "md", sm: "sm" }}
            >
              Cancel
            </Button>
            <Button
              colorScheme="blue"
              onClick={handleReasonSubmit}
              isDisabled={
                !selectedReason ||
                (selectedReason === "other" && !reasonDetails.trim())
              }
              isLoading={submittingButton === "no"}
              loadingText="Submitting..."
              size={{ base: "md", sm: "sm" }}
            >
              Submit
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};
