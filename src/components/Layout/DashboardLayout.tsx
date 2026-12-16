import React, { ReactNode } from "react";
import {
  Box,
  Drawer,
  DrawerContent,
  useDisclosure,
} from "@chakra-ui/react";
import dynamic from "next/dynamic";

import { TopNav } from "./TopNav";
import { SidebarContent } from "./SidebarContent";
import { Footer } from "@/components/Footer";
import { UnverifiedEmailBanner } from "@/components/Dashboard/UnverifiedEmailBanner";

const ChatWidget = dynamic(() => import("@/components/Chat/ChatWidget"), { ssr: false });

interface DashboardLayoutProps {
  children: ReactNode;
}

const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const { isOpen, onOpen, onClose } = useDisclosure();

  return (
    <Box minH="100vh" bg="surface.bg">
      <SidebarContent
        onClose={onClose}
        display={{ base: "none", md: "block" }}
      />
      <Drawer
        allowPinchZoom
        isOpen={isOpen}
        placement="left"
        onClose={onClose}
        returnFocusOnClose={false}
        onOverlayClick={onClose}
        size="full"
      >
        <DrawerContent>
          <SidebarContent onClose={onClose} />
        </DrawerContent>
      </Drawer>
      <TopNav onOpen={onOpen} />
      <Box
        ml={{ base: 0, md: 60 }}
        p="4"
        pb={{ base: 12, md: 10 }}
        overflow="hidden"
      >
        <UnverifiedEmailBanner />
        {children}
      </Box>
      <Footer minimal />
      <ChatWidget />
    </Box>
  );
};

export default DashboardLayout;
