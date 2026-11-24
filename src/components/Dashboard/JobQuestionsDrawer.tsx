import { JobResult } from "@/types/JobResult";
import { RejectionSignalSummary } from "@/types/RejectionSignalSummary";
import {
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  VStack,
  useBreakpointValue,
} from "@chakra-ui/react";

import { GenerateAnswer } from "./GenerateAnswer";
import { ApplicationStatusBanner } from "./ApplicationStatusBanner";

interface JobQuestionsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  jobResult: JobResult | null;
  onStatusUpdate?: (
    matchId: string,
    applied: boolean,
    signal?: RejectionSignalSummary | null
  ) => void;
}

export const JobQuestionsDrawer = ({
  isOpen,
  onClose,
  jobResult,
  onStatusUpdate,
}: JobQuestionsDrawerProps) => {
  const drawerSize = useBreakpointValue({ base: "full", md: "xl" }) as "full" | "xl";
  return (
    <Drawer allowPinchZoom placement="right" size={drawerSize} isOpen={isOpen} onClose={onClose}>
      <DrawerOverlay />
      <DrawerContent>
        <DrawerCloseButton />
        <DrawerHeader pr={12} minW={0} overflowWrap="anywhere">
          {jobResult?.job?.title} at {jobResult?.job?.company}
        </DrawerHeader>
        <DrawerBody>
          <VStack align="stretch" spacing={6} pt={6} minW={0}>
            <ApplicationStatusBanner
              jobResult={jobResult}
              onStatusUpdate={onStatusUpdate}
              onClose={onClose}
            />
            {jobResult?._id && <GenerateAnswer jobResultId={jobResult._id} />}
          </VStack>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
};
